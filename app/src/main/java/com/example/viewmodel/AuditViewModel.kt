package com.example.viewmodel

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AuditRepository
import com.example.data.DefaultQuestions
import com.example.data.toIndonesianFirestoreMessage
import com.example.model.AuditQuestion
import com.example.model.QuestionOption
import com.example.model.SecurityAssessment
import com.example.model.UiState
import com.example.model.UserProfile
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * ViewModel utama yang mengelola state terisolasi untuk profil pengguna, bank pertanyaan,
 * pengisian kuesioner, riwayat penilaian, dan panel admin.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class AuditViewModel(
    private val repository: AuditRepository,
    val currentUserId: String,
    private val userDisplayName: String?,
    private val userEmail: String?,
    private val isEmailVerified: Boolean
) : ViewModel() {

    // =========================================================================
    // PEMICU RETRY & SINKRONISASI PROFIL AWAL
    // =========================================================================

    private val profileRetryTrigger = MutableStateFlow(0)
    private val questionsRetryTrigger = MutableStateFlow(0)
    private val historyRetryTrigger = MutableStateFlow(0)
    private val adminAssessmentsRetryTrigger = MutableStateFlow(0)
    private val adminUsersRetryTrigger = MutableStateFlow(0)

    private val _profileSyncError = MutableStateFlow<String?>(null)
    val profileSyncError: StateFlow<String?> = _profileSyncError.asStateFlow()

    init {
        syncUserProfile()
    }

    /**
     * Memastikan dokumen profil `users/{uid}` tersedia dan sinkron dengan akun Firebase Auth aktif.
     */
    fun syncUserProfile() {
        viewModelScope.launch {
            _profileSyncError.value = null
            repository.ensureUserProfile(
                uid = currentUserId,
                displayName = userDisplayName,
                email = userEmail,
                isEmailVerified = isEmailVerified
            ).onFailure { error ->
                _profileSyncError.value = toIndonesianFirestoreMessage(error)
            }
        }
    }

    // =========================================================================
    // ALIRAN STATE TERISOLASI (PROFIL, SOAL, RIWAYAT & DATA ADMIN)
    // =========================================================================

    /**
     * State profil pengguna saat ini dengan isolasi error mandiri.
     */
    val profileState: StateFlow<UiState<UserProfile>> = profileRetryTrigger
        .flatMapLatest {
            repository.observeUserProfile(currentUserId)
                .map<UserProfile?, UiState<UserProfile>> { profile ->
                    if (profile != null) {
                        UiState.Success(profile)
                    } else {
                        UiState.Success(
                            UserProfile(
                                id = currentUserId,
                                userId = currentUserId,
                                nama = AuditRepository.resolveDisplayName(userDisplayName, userEmail),
                                email = userEmail ?: "",
                                role = AuditRepository.resolveInitialRole(userEmail, isEmailVerified)
                            )
                        )
                    }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val rootError = firestoreError ?: error
                    Log.w(TAG, "Gagal memuat profil pengguna", rootError)
                    emit(UiState.Error(toIndonesianFirestoreMessage(rootError)))
                }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    /**
     * Satu aliran snapshot bersama dari koleksi `questions` Firestore untuk mencegah listener ganda.
     */
    private val remoteQuestionsFlow: StateFlow<UiState<List<AuditQuestion>>> = questionsRetryTrigger
        .flatMapLatest {
            repository.observeQuestions()
                .map<List<AuditQuestion>, UiState<List<AuditQuestion>>> { UiState.Success(it) }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val rootError = firestoreError ?: error
                    Log.w(TAG, "Gagal memuat bank pertanyaan", rootError)
                    emit(UiState.Error(toIndonesianFirestoreMessage(rootError)))
                }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    /**
     * State daftar pertanyaan dari Firestore. Jika koleksi masih kosong,
     * otomatis menampilkan 20 pertanyaan starter bawaan agar aplikasi siap pakai.
     */
    val questionsState: StateFlow<UiState<List<AuditQuestion>>> = remoteQuestionsFlow
        .map { state ->
            when (state) {
                is UiState.Loading -> UiState.Loading
                is UiState.Error -> state
                is UiState.Success -> {
                    val resolved = if (state.data.isEmpty()) DefaultQuestions.starterList else state.data
                    UiState.Success(resolved)
                }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    /**
     * Jumlah pertanyaan yang benar-benar sudah tersimpan di Firestore (0 bila masih mode starter).
     */
    val remoteQuestionsCount: StateFlow<Int> = remoteQuestionsFlow
        .map { state -> (state as? UiState.Success)?.data?.size ?: 0 }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = 0
        )

    /**
     * Jumlah soal bawaan standar yang belum dimuat ke Firestore.
     */
    val missingDefaultQuestionsCount: StateFlow<Int> = remoteQuestionsFlow
        .map { state ->
            val remote = (state as? UiState.Success)?.data ?: return@map 0
            val existingIds = remote.mapTo(mutableSetOf()) { it.id }
            DefaultQuestions.starterList.count { it.id !in existingIds }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = 0
        )

    /**
     * Riwayat penilaian milik pengguna saat ini (terisolasi dari error bagian lain).
     */
    val historyState: StateFlow<UiState<List<SecurityAssessment>>> = historyRetryTrigger
        .flatMapLatest {
            repository.observeUserAssessments(currentUserId)
                .map<List<SecurityAssessment>, UiState<List<SecurityAssessment>>> { UiState.Success(it) }
                .catch { error ->
                    val firestoreError = unwrapFirestoreError(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val rootError = firestoreError ?: error
                    Log.w(TAG, "Gagal memuat riwayat penilaian", rootError)
                    emit(UiState.Error(toIndonesianFirestoreMessage(rootError)))
                }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    /**
     * Rekap penilaian seluruh pengguna — hanya aktif berlangganan ketika peran pengguna adalah `admin`.
     */
    val adminAssessmentsState: StateFlow<UiState<List<SecurityAssessment>>> = profileState
        .flatMapLatest { profState ->
            val isAdmin = (profState as? UiState.Success)?.data?.isAdminRole == true
            if (!isAdmin) {
                flowOf(UiState.Success(emptyList()))
            } else {
                adminAssessmentsRetryTrigger.flatMapLatest {
                    repository.observeAllAssessments()
                        .map<List<SecurityAssessment>, UiState<List<SecurityAssessment>>> {
                            UiState.Success(it)
                        }
                        .catch { error ->
                            val firestoreError = unwrapFirestoreError(error)
                            if (firestoreError == null && error is CancellationException) throw error
                            val rootError = firestoreError ?: error
                            Log.w(TAG, "Gagal memuat rekap penilaian admin", rootError)
                            emit(UiState.Error(toIndonesianFirestoreMessage(rootError)))
                        }
                }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    /**
     * Daftar akun pengguna & admin terdaftar/aktif — hanya aktif berlangganan ketika peran adalah `admin`.
     */
    val adminUsersState: StateFlow<UiState<List<UserProfile>>> = profileState
        .flatMapLatest { profState ->
            val isAdmin = (profState as? UiState.Success)?.data?.isAdminRole == true
            if (!isAdmin) {
                flowOf(UiState.Success(emptyList()))
            } else {
                adminUsersRetryTrigger.flatMapLatest {
                    repository.observeAllUsers()
                        .map<List<UserProfile>, UiState<List<UserProfile>>> { UiState.Success(it) }
                        .catch { error ->
                            val firestoreError = unwrapFirestoreError(error)
                            if (firestoreError == null && error is CancellationException) throw error
                            val rootError = firestoreError ?: error
                            Log.w(TAG, "Gagal memuat daftar akun terdaftar", rootError)
                            emit(UiState.Error(toIndonesianFirestoreMessage(rootError)))
                        }
                }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    // =========================================================================
    // STATE FORMULIR KUESIONER, UMPAN BALIK & AKSI MUAT ULANG
    // =========================================================================

    // State jawaban kuesioner yang sedang diisi (mendukung opsi dinamis per pertanyaan)
    private val _selectedAnswers = MutableStateFlow<Map<String, QuestionOption>>(emptyMap())
    val selectedAnswers: StateFlow<Map<String, QuestionOption>> = _selectedAnswers.asStateFlow()

    private val _selectedAssessment = MutableStateFlow<SecurityAssessment?>(null)
    val selectedAssessment: StateFlow<SecurityAssessment?> = _selectedAssessment.asStateFlow()

    private val _isSubmittingAssessment = MutableStateFlow(false)
    val isSubmittingAssessment: StateFlow<Boolean> = _isSubmittingAssessment.asStateFlow()

    private val _isAdminMutating = MutableStateFlow(false)
    val isAdminMutating: StateFlow<Boolean> = _isAdminMutating.asStateFlow()

    private val _feedbackMessage = MutableStateFlow<String?>(null)
    val feedbackMessage: StateFlow<String?> = _feedbackMessage.asStateFlow()

    private val _feedbackIsError = MutableStateFlow(false)
    val feedbackIsError: StateFlow<Boolean> = _feedbackIsError.asStateFlow()

    /** Memicu sinkronisasi ulang profil dan memulai ulang aliran snapshot `users/{uid}`. */
    fun refreshProfile() {
        syncUserProfile()
        profileRetryTrigger.update { it + 1 }
    }

    /** Memuat ulang aliran bank pertanyaan dari Firestore setelah terjadi error jaringan/izin. */
    fun refreshQuestions() {
        questionsRetryTrigger.update { it + 1 }
    }

    /** Memuat ulang aliran riwayat penilaian milik pengguna aktif. */
    fun refreshHistory() {
        historyRetryTrigger.update { it + 1 }
    }

    /** Memuat ulang aliran seluruh rekap penilaian organisasi pada Panel Admin. */
    fun refreshAdminAssessments() {
        adminAssessmentsRetryTrigger.update { it + 1 }
    }

    /** Memuat ulang daftar akun pengguna dan admin terdaftar pada Panel Admin. */
    fun refreshAdminUsers() {
        adminUsersRetryTrigger.update { it + 1 }
    }

    /** Mencatat pilihan jawaban sementara untuk satu ID pertanyaan pada sesi kuesioner aktif. */
    fun selectAnswer(questionId: String, option: QuestionOption) {
        _selectedAnswers.update { current ->
            current + (questionId to option)
        }
    }

    /** Mengosongkan seluruh jawaban sementara saat pengguna memulai sesi penilaian baru. */
    fun resetQuestionnaire() {
        _selectedAnswers.value = emptyMap()
    }

    /** Menetapkan objek penilaian yang sedang dibuka agar tampil di layar Detail Hasil. */
    fun openAssessmentResult(assessment: SecurityAssessment) {
        _selectedAssessment.value = assessment
    }

    /** Menghapus pesan notifikasi snackbar setelah selesai ditampilkan ke pengguna. */
    fun clearFeedback() {
        _feedbackMessage.value = null
    }

    // =========================================================================
    // AKSI SIMPAN PENILAIAN & MUTASI DATA ADMIN
    // =========================================================================

    /**
     * Mengirim hasil kuesioner ke Firestore dengan guard anti-dobel klik,
     * lalu mereset draf jawaban dan membuka layar hasil jika berhasil.
     */
    fun submitAssessment(
        questions: List<AuditQuestion>,
        onSuccess: (SecurityAssessment) -> Unit
    ) {
        if (_isSubmittingAssessment.value) return
        viewModelScope.launch {
            _isSubmittingAssessment.value = true
            val profileName = (profileState.value as? UiState.Success)?.data?.nama
                ?: userDisplayName
                ?: "Pengguna Audit"

            repository.submitAssessment(
                userId = currentUserId,
                userNama = profileName,
                questions = questions,
                selectedAnswers = _selectedAnswers.value
            ).onSuccess { saved ->
                _selectedAssessment.value = saved
                _selectedAnswers.value = emptyMap()
                _feedbackIsError.value = false
                _feedbackMessage.value = "Penilaian berhasil disimpan ke riwayat."
                onSuccess(saved)
            }.onFailure { error ->
                _feedbackIsError.value = true
                _feedbackMessage.value = toIndonesianFirestoreMessage(error)
            }
            _isSubmittingAssessment.value = false
        }
    }

    /**
     * Menambah pertanyaan baru atau memperbarui soal beserta opsi jawabannya (khusus Admin),
     * lalu memanggil [onComplete] untuk menutup dialog editor bila sukses.
     */
    fun saveQuestion(
        questionId: String?,
        domainId: Int,
        domainNama: String,
        urutan: Int,
        teksPertanyaan: String,
        rekomendasi: String,
        options: List<QuestionOption>,
        onComplete: () -> Unit
    ) {
        viewModelScope.launch {
            _isAdminMutating.value = true
            repository.saveQuestion(
                questionId = questionId,
                domainId = domainId,
                domainNama = domainNama,
                urutan = urutan,
                teksPertanyaan = teksPertanyaan,
                rekomendasi = rekomendasi,
                options = options
            ).onSuccess {
                _feedbackIsError.value = false
                _feedbackMessage.value = if (questionId.isNullOrBlank()) {
                    "Pertanyaan baru berhasil ditambahkan."
                } else {
                    "Pertanyaan & opsi jawaban berhasil disimpan."
                }
                onComplete()
            }.onFailure { error ->
                _feedbackIsError.value = true
                _feedbackMessage.value = toIndonesianFirestoreMessage(error)
            }
            _isAdminMutating.value = false
        }
    }

    /** Menghapus satu butir pertanyaan dari koleksi `questions` beserta umpan balik statusnya. */
    fun deleteQuestion(questionId: String) {
        viewModelScope.launch {
            _isAdminMutating.value = true
            repository.deleteQuestion(questionId)
                .onSuccess {
                    _feedbackIsError.value = false
                    _feedbackMessage.value = "Pertanyaan berhasil dihapus."
                }
                .onFailure { error ->
                    _feedbackIsError.value = true
                    _feedbackMessage.value = toIndonesianFirestoreMessage(error)
                }
            _isAdminMutating.value = false
        }
    }

    /** Memuat pertanyaan standar bawaan yang belum tersimpan di Firestore tanpa menimpa soal eksisting. */
    fun seedDefaultQuestions() {
        viewModelScope.launch {
            _isAdminMutating.value = true
            repository.seedDefaultQuestions()
                .onSuccess { count ->
                    _feedbackIsError.value = false
                    _feedbackMessage.value = if (count == 0) {
                        "Seluruh 20 pertanyaan standar sudah tersedia di Firestore."
                    } else {
                        "$count pertanyaan standar berhasil dimuat ke Firestore."
                    }
                }
                .onFailure { error ->
                    _feedbackIsError.value = true
                    _feedbackMessage.value = toIndonesianFirestoreMessage(error)
                }
            _isAdminMutating.value = false
        }
    }

    /** Menghapus dokumen hasil penilaian tertentu dan membersihkan pilihan aktif jika ID-nya sama. */
    fun deleteAssessment(assessmentId: String) {
        viewModelScope.launch {
            _isAdminMutating.value = true
            repository.deleteAssessment(assessmentId)
                .onSuccess {
                    if (_selectedAssessment.value?.id == assessmentId) {
                        _selectedAssessment.value = null
                    }
                    _feedbackIsError.value = false
                    _feedbackMessage.value = "Data penilaian berhasil dihapus."
                }
                .onFailure { error ->
                    _feedbackIsError.value = true
                    _feedbackMessage.value = toIndonesianFirestoreMessage(error)
                }
            _isAdminMutating.value = false
        }
    }

    /** Mengekstrak [FirebaseFirestoreException] terdalam agar error izin tetap tertangkap walau dibungkus pembatalan Flow. */
    private fun unwrapFirestoreError(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()

    private companion object {
        const val TAG = "AuditViewModel"
        const val STOP_TIMEOUT_MILLIS = 5000L
    }
}
