package com.example.data

import android.content.Context
import com.example.R
import com.example.model.AuditQuestion
import com.example.model.QuestionOption
import com.example.model.SecurityAssessment
import com.example.model.UserProfile
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout

/**
 * Repositori utama Cloud Firestore untuk profil pengguna, bank soal, dan riwayat penilaian.
 * Seluruh instance Firestore terhubung ke database bernama R.string.firestore_database_id.
 */
class AuditRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    // =========================================================================
    // GUARD SESI & SINKRONISASI PROFIL PENGGUNA
    // =========================================================================

    /**
     * Memastikan ada sesi Firebase Auth aktif sebelum mengakses koleksi Firestore apa pun.
     */
    private fun requireUserId(): String {
        return auth.currentUser?.uid?.takeIf { it.isNotBlank() }
            ?: throw IllegalStateException("Pengguna wajib login terlebih dahulu sebelum mengakses data.")
    }

    /**
     * Memastikan dokumen profil `users/{uid}` tersedia di Firestore dan sinkron dengan akun aktif.
     * Peran (`role`) murni ditentukan oleh dokumen Firestore (selalu `"pengguna"` saat registrasi baru,
     * tanpa email admin hardcoded di sisi klien).
     *
     * @param uid UID pengguna dari Firebase Authentication.
     * @param displayName Nama tampilan dari Firebase Auth jika tersedia.
     * @param email Alamat email pengguna.
     * @param isEmailVerified Status verifikasi email dari Firebase Auth.
     * @return Result berisi [UserProfile] yang tersimpan atau error jika gagal.
     */
    suspend fun ensureUserProfile(
        uid: String,
        displayName: String?,
        email: String?,
        isEmailVerified: Boolean
    ): Result<UserProfile> {
        val path = "users/$uid"
        return try {
            val currentUid = requireUserId()
            check(currentUid == uid) { "UID pengguna tidak sesuai sesi aktif." }
            check(isEmailVerified) { "Email akun wajib terverifikasi sebelum sinkronisasi profil." }
            val docRef = db.collection("users").document(uid)
            val snapshot = docRef.get().await()

            val safeEmail = email?.trim()?.lowercase()?.take(160)?.takeIf { it.length >= 3 }
                ?: "$uid@users.audit"
            val resolvedPendingName = PendingDisplayNameStore.consume(safeEmail)
            val explicitName = (resolvedPendingName ?: displayName ?: auth.currentUser?.displayName)
                ?.trim()
                ?.take(100)
                ?.takeIf { it.isNotBlank() }
            val safeName = resolveDisplayName(explicitName, safeEmail)

            if (!snapshot.exists()) {
                val initialRole = "pengguna"
                val payload = mapOf(
                    "userId" to uid,
                    "nama" to safeName,
                    "email" to safeEmail,
                    "role" to initialRole,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                docRef.set(payload).await()
                Result.success(
                    UserProfile(
                        id = uid,
                        userId = uid,
                        nama = safeName,
                        email = safeEmail,
                        role = initialRole
                    )
                )
            } else {
                val existingProfile = snapshot.toObject(
                    UserProfile::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                ) ?: UserProfile(id = uid, userId = uid, nama = safeName, email = safeEmail)

                val nextName = when {
                    explicitName != null && existingProfile.nama != explicitName -> explicitName
                    existingProfile.nama.isBlank() -> safeName
                    else -> existingProfile.nama
                }
                val nextEmail = if (existingProfile.email.lowercase() != safeEmail) {
                    safeEmail
                } else {
                    existingProfile.email
                }

                val updates = mutableMapOf<String, Any>()
                if (nextName != existingProfile.nama) updates["nama"] = nextName
                if (nextEmail != existingProfile.email) updates["email"] = nextEmail

                if (updates.isNotEmpty()) {
                    updates["updatedAt"] = FieldValue.serverTimestamp()
                    docRef.update(updates).await()
                }
                Result.success(
                    existingProfile.copy(
                        id = uid,
                        nama = nextName,
                        email = nextEmail
                    )
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    // =========================================================================
    // ALIRAN REAL-TIME (SNAPSHOT OBSERVERS)
    // =========================================================================

    /**
     * Mengamati profil pengguna secara real-time.
     */
    fun observeUserProfile(uid: String): Flow<UserProfile?> = flow {
        val activeUid = requireUserId()
        check(activeUid == uid) { "UID pengguna tidak valid." }
        val path = "users/$uid"
        emitAll(
            db.collection("users").document(uid)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObject(
                        UserProfile::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    /**
     * Mengamati seluruh pertanyaan dari koleksi `questions` dengan batas aman maksimal 50 soal,
     * terurut berdasarkan domain dan nomor urutan.
     */
    fun observeQuestions(): Flow<List<AuditQuestion>> = flow {
        val uid = requireUserId()
        val path = "questions"
        emitAll(
            db.collection(path)
                .limit(LIMIT_QUESTIONS)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        AuditQuestion::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedWith(compareBy({ it.domainId }, { it.urutan }))
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    /**
     * Mengamati riwayat penilaian milik pengguna yang sedang login (terfilter `userId == uid`, batas 50 dokumen).
     */
    fun observeUserAssessments(uid: String): Flow<List<SecurityAssessment>> = flow {
        val activeUid = requireUserId()
        check(activeUid == uid) { "Akses riwayat hanya diperbolehkan untuk pemilik akun." }
        val path = "assessments"
        emitAll(
            db.collection(path)
                .whereEqualTo("userId", uid)
                .limit(LIMIT_USER_ASSESSMENTS)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        SecurityAssessment::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    /**
     * Mengamati rekap penilaian terbaru seluruh pengguna (khusus peran Admin, batas 100 dokumen terbaru).
     */
    fun observeAllAssessments(): Flow<List<SecurityAssessment>> = flow {
        val uid = requireUserId()
        val path = "assessments"
        emitAll(
            db.collection(path)
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .limit(LIMIT_ADMIN_ASSESSMENTS)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        SecurityAssessment::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    /**
     * Mengamati daftar akun pengguna dan admin yang terdaftar/aktif (khusus peran Admin, batas 200 akun).
     * Diurutkan dengan admin terlebih dahulu lalu nama secara alfabetis.
     */
    fun observeAllUsers(): Flow<List<UserProfile>> = flow {
        val uid = requireUserId()
        val path = "users"
        emitAll(
            db.collection(path)
                .limit(LIMIT_ADMIN_USERS)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        UserProfile::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedWith(
                        compareByDescending<UserProfile> { it.isAdminRole }
                            .thenBy { it.nama.lowercase() }
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    // =========================================================================
    // OPERASI TULIS PENILAIAN & MANAJEMEN BANK SOAL (ADMIN)
    // =========================================================================

    /**
     * Menghitung skor dan menyimpan snapshot permanen hasil penilaian ke koleksi `assessments`
     * dengan batas aman maksimal 50 butir sesuai aturan keamanan Firestore.
     */
    suspend fun submitAssessment(
        userId: String,
        userNama: String,
        questions: List<AuditQuestion>,
        selectedAnswers: Map<String, QuestionOption>
    ): Result<SecurityAssessment> {
        var path = "assessments"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Sesi akun berubah; penolakan penyimpanan lintas pengguna." }
            require(questions.isNotEmpty()) { "Daftar pertanyaan tidak boleh kosong." }

            val cappedQuestions = questions
                .sortedWith(compareBy({ it.domainId }, { it.urutan }))
                .take(50)
            val computed = ScoringEngine.compute(cappedQuestions, selectedAnswers)
            val safeUserName = userNama.trim().take(100).ifBlank { "Pengguna Audit" }
            val docRef = db.collection("assessments").document()
            path = docRef.path

            val answersPayload = computed.answers.map { ans ->
                mapOf(
                    "questionId" to ans.questionId,
                    "domainId" to ans.domainId,
                    "domainNama" to ans.domainNama,
                    "urutan" to ans.urutan,
                    "teksPertanyaan" to ans.teksPertanyaan,
                    "jawaban" to ans.jawaban,
                    "skor" to ans.skor,
                    "rekomendasi" to ans.rekomendasi
                )
            }

            val sealedAtMillis = System.currentTimeMillis()
            val integrityHash = AuditIntegrityCrypto.computeHash(
                userId = uid,
                userNama = safeUserName,
                skorTotal = computed.skorTotal,
                tingkat = computed.tingkat.label,
                skorDomain = computed.skorDomain,
                answers = computed.answers,
                sealedAtMillis = sealedAtMillis
            )

            val payload = mapOf(
                "userId" to uid,
                "userNama" to safeUserName,
                "skorTotal" to computed.skorTotal,
                "tingkat" to computed.tingkat.label,
                "skorDomain" to computed.skorDomain,
                "answers" to answersPayload,
                "integrityHash" to integrityHash,
                "sealedAtMillis" to sealedAtMillis,
                "createdAt" to FieldValue.serverTimestamp()
            )

            withTimeout(SUBMIT_TIMEOUT_MILLIS) {
                docRef.set(payload).await()
            }

            Result.success(
                SecurityAssessment(
                    id = docRef.id,
                    userId = uid,
                    userNama = safeUserName,
                    skorTotal = computed.skorTotal,
                    tingkat = computed.tingkat.label,
                    skorDomain = computed.skorDomain,
                    answers = computed.answers,
                    integrityHash = integrityHash,
                    sealedAtMillis = sealedAtMillis,
                    createdAt = Timestamp.now()
                )
            )
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    /**
     * Menambah atau memperbarui pertanyaan beserta daftar opsi jawabannya (2–5 opsi) pada koleksi `questions` (khusus Admin).
     * Bila menyunting butir soal starter (`default_XX`) yang belum tersimpan di Firestore, otomatis membuatnya terlebih dahulu.
     */
    suspend fun saveQuestion(
        questionId: String?,
        domainId: Int,
        domainNama: String,
        urutan: Int,
        teksPertanyaan: String,
        rekomendasi: String,
        options: List<QuestionOption>
    ): Result<Unit> {
        var path = "questions"
        var opType = if (questionId.isNullOrBlank()) OperationType.CREATE else OperationType.UPDATE
        return try {
            requireUserId()
            val cleanDomainNama = domainNama.trim()
            val cleanTeks = teksPertanyaan.trim()
            val cleanRekomendasi = rekomendasi.trim()

            require(domainId in 1..5) { "ID domain harus antara 1 sampai 5." }
            require(cleanDomainNama.length in 2..100) { "Nama domain harus 2–100 karakter." }
            require(urutan in 1..50) { "Urutan soal harus antara 1 sampai 50." }
            require(cleanTeks.length in 5..500) { "Teks pertanyaan harus 5–500 karakter." }
            require(cleanRekomendasi.length in 5..800) { "Rekomendasi harus 5–800 karakter." }
            require(options.size in 2..5) { "Setiap soal harus memiliki 2 sampai 5 opsi jawaban." }

            val sanitizedOptions = options.mapIndexed { idx, opt ->
                val cleanLabel = opt.label.trim().take(60)
                require(cleanLabel.isNotEmpty()) { "Label opsi jawaban ke-${idx + 1} wajib diisi." }
                val cleanDesc = opt.description.trim().take(140)
                val safeScore = opt.score.coerceIn(0L, 100L)
                val safeKey = opt.key.trim().take(40).ifBlank { "opt_${idx + 1}" }
                mapOf(
                    "key" to safeKey,
                    "label" to cleanLabel,
                    "description" to cleanDesc,
                    "score" to safeScore
                )
            }

            val collectionEmpty = db.collection("questions").limit(1).get().await().isEmpty

            if (questionId.isNullOrBlank()) {
                val docRef = db.collection("questions").document()
                path = docRef.path
                opType = OperationType.CREATE
                val payload = mapOf(
                    "domainId" to domainId.toLong(),
                    "domainNama" to cleanDomainNama,
                    "urutan" to urutan.toLong(),
                    "teksPertanyaan" to cleanTeks,
                    "rekomendasi" to cleanRekomendasi,
                    "options" to sanitizedOptions,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (collectionEmpty) {
                    val batch = db.batch()
                    DefaultQuestions.starterList.forEach { q ->
                        batch.set(db.collection("questions").document(q.id), buildStarterPayload(q))
                    }
                    batch.set(docRef, payload)
                    batch.commit().await()
                } else {
                    docRef.set(payload).await()
                }
            } else {
                val docRef = db.collection("questions").document(questionId)
                path = docRef.path
                val existingSnap = docRef.get().await()
                if (!existingSnap.exists()) {
                    opType = OperationType.CREATE
                    val payload = mapOf(
                        "domainId" to domainId.toLong(),
                        "domainNama" to cleanDomainNama,
                        "urutan" to urutan.toLong(),
                        "teksPertanyaan" to cleanTeks,
                        "rekomendasi" to cleanRekomendasi,
                        "options" to sanitizedOptions,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    if (collectionEmpty) {
                        val batch = db.batch()
                        DefaultQuestions.starterList
                            .filter { it.id != questionId }
                            .forEach { q ->
                                batch.set(db.collection("questions").document(q.id), buildStarterPayload(q))
                            }
                        batch.set(docRef, payload)
                        batch.commit().await()
                    } else {
                        docRef.set(payload).await()
                    }
                } else {
                    opType = OperationType.UPDATE
                    docRef.update(
                        mapOf(
                            "domainId" to domainId.toLong(),
                            "domainNama" to cleanDomainNama,
                            "urutan" to urutan.toLong(),
                            "teksPertanyaan" to cleanTeks,
                            "rekomendasi" to cleanRekomendasi,
                            "options" to sanitizedOptions,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, opType, path)
            Result.failure(e)
        }
    }

    /**
     * Menyusun payload Firestore untuk satu butir soal starter saat seeding otomatis dari daftar bawaan.
     */
    private fun buildStarterPayload(q: AuditQuestion): Map<String, Any> = mapOf(
        "domainId" to q.domainId,
        "domainNama" to q.domainNama,
        "urutan" to q.urutan,
        "teksPertanyaan" to q.teksPertanyaan,
        "rekomendasi" to q.rekomendasi,
        "options" to q.resolvedOptions().map { opt ->
            mapOf(
                "key" to opt.key,
                "label" to opt.label,
                "description" to opt.description,
                "score" to opt.score
            )
        },
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp()
    )

    /**
     * Menghapus pertanyaan dari koleksi `questions` (khusus Admin).
     */
    suspend fun deleteQuestion(questionId: String): Result<Unit> {
        val path = "questions/$questionId"
        return try {
            requireUserId()
            require(questionId.isNotBlank()) { "ID pertanyaan tidak boleh kosong." }
            db.collection("questions").document(questionId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    /**
     * Mengisi pertanyaan standar yang belum ada ke koleksi `questions` secara batch (khusus Admin),
     * tanpa menimpa soal yang sudah ada atau telah disunting Admin.
     */
    suspend fun seedDefaultQuestions(): Result<Int> {
        val path = "questions"
        return try {
            requireUserId()
            val existingSnapshot = db.collection(path).get().await()
            val existingIds = existingSnapshot.documents.mapTo(mutableSetOf()) { it.id }
            val missing = DefaultQuestions.starterList.filter { it.id !in existingIds }
            if (missing.isEmpty()) {
                return Result.success(0)
            }

            val batch = db.batch()
            missing.forEach { q ->
                val docRef = db.collection(path).document(q.id)
                val optionMaps = q.resolvedOptions().map { opt ->
                    mapOf(
                        "key" to opt.key,
                        "label" to opt.label,
                        "description" to opt.description,
                        "score" to opt.score
                    )
                }
                val payload = mapOf(
                    "domainId" to q.domainId,
                    "domainNama" to q.domainNama,
                    "urutan" to q.urutan,
                    "teksPertanyaan" to q.teksPertanyaan,
                    "rekomendasi" to q.rekomendasi,
                    "options" to optionMaps,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                batch.set(docRef, payload)
            }
            batch.commit().await()
            Result.success(missing.size)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    /**
     * Menghapus dokumen hasil penilaian tertentu (khusus Admin).
     */
    suspend fun deleteAssessment(assessmentId: String): Result<Unit> {
        val path = "assessments/$assessmentId"
        return try {
            requireUserId()
            require(assessmentId.isNotBlank()) { "ID penilaian tidak boleh kosong." }
            db.collection("assessments").document(assessmentId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // =========================================================================
    // UTILITAS ERROR & BATAS KUERI FIRESTORE
    // =========================================================================

    /**
     * Mengambil [FirebaseFirestoreException] terdalam dari rantai pengecualian agar logging akurat.
     */
    private fun unwrapFirestoreError(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()

    companion object {
        private const val LIMIT_QUESTIONS = 50L
        private const val LIMIT_USER_ASSESSMENTS = 50L
        private const val LIMIT_ADMIN_ASSESSMENTS = 100L
        private const val LIMIT_ADMIN_USERS = 200L
        private const val SUBMIT_TIMEOUT_MILLIS = 15_000L

        /**
         * Menentukan nama tampilan yang aman untuk disimpan di Firestore.
         */
        fun resolveDisplayName(displayName: String?, email: String?): String {
            val cleanName = displayName?.trim()?.take(100)?.takeIf { it.isNotBlank() }
            if (cleanName != null) return cleanName
            val cleanEmail = email?.trim().orEmpty()
            return cleanEmail.substringBefore('@').take(100).takeIf { it.isNotBlank() }
                ?: "Pengguna VERISAKA"
        }
    }
}
