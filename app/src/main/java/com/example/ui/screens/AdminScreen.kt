package com.example.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoFixHigh
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.ScoringEngine
import com.example.model.AuditQuestion
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.example.model.UiState
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard

/**
 * Panel Admin khusus pengguna dengan role `admin` untuk memantau rekap penilaian seluruh pengguna
 * serta mengelola (tambah/ubah/hapus/seed) bank soal pada koleksi Firestore `questions`.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminScreen(
    adminAssessmentsState: UiState<List<SecurityAssessment>>,
    questionsState: UiState<List<AuditQuestion>>,
    remoteQuestionsCount: Int,
    isMutating: Boolean,
    onRetryAssessments: () -> Unit,
    onRetryQuestions: () -> Unit,
    onOpenAssessment: (SecurityAssessment) -> Unit,
    onDeleteAssessment: (String) -> Unit,
    onSaveQuestion: (
        questionId: String?,
        domainId: Int,
        domainNama: String,
        urutan: Int,
        teksPertanyaan: String,
        rekomendasi: String,
        onComplete: () -> Unit
    ) -> Unit,
    onDeleteQuestion: (String) -> Unit,
    onSeedDefaults: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf("") }
    var maturityFilter by remember { mutableStateOf("Semua") }
    var domainFilter by remember { mutableIntStateOf(0) }

    var editingQuestion by remember { mutableStateOf<AuditQuestion?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }
    var questionToDelete by remember { mutableStateOf<AuditQuestion?>(null) }
    var assessmentToDelete by remember { mutableStateOf<SecurityAssessment?>(null) }

    if (showCreateDialog || editingQuestion != null) {
        QuestionEditorDialog(
            initial = editingQuestion,
            isSaving = isMutating,
            onDismiss = {
                showCreateDialog = false
                editingQuestion = null
            },
            onSave = { domainId, domainNama, urutan, teks, rekom ->
                onSaveQuestion(
                    editingQuestion?.id,
                    domainId,
                    domainNama,
                    urutan,
                    teks,
                    rekom
                ) {
                    showCreateDialog = false
                    editingQuestion = null
                }
            }
        )
    }

    questionToDelete?.let { q ->
        ConfirmActionDialog(
            title = "Hapus Pertanyaan?",
            message = "Pertanyaan No. ${q.urutan} (${q.domainNama}) akan dihapus dari bank soal Firestore.",
            confirmLabel = "Hapus",
            isDestructive = true,
            onConfirm = {
                onDeleteQuestion(q.id)
                questionToDelete = null
            },
            onDismiss = { questionToDelete = null }
        )
    }

    assessmentToDelete?.let { ass ->
        ConfirmActionDialog(
            title = "Hapus Hasil Penilaian?",
            message = "Riwayat milik ${ass.userNama} dengan skor ${ScoringEngine.formatScore(ass.skorTotal)} akan dihapus.",
            confirmLabel = "Hapus",
            isDestructive = true,
            onConfirm = {
                onDeleteAssessment(ass.id)
                assessmentToDelete = null
            },
            onDismiss = { assessmentToDelete = null }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
    ) {
        PrimaryTabRow(selectedTabIndex = selectedTab) {
            Tab(
                selected = selectedTab == 0,
                onClick = { selectedTab = 0 },
                text = { Text("Rekap Penilaian") },
                modifier = Modifier.heightIn(min = 48.dp)
            )
            Tab(
                selected = selectedTab == 1,
                onClick = { selectedTab = 1 },
                text = { Text("Manajemen Soal") },
                modifier = Modifier.heightIn(min = 48.dp)
            )
        }

        if (selectedTab == 0) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        label = { Text("Cari nama pengguna...") },
                        leadingIcon = {
                            Icon(Icons.Outlined.Search, contentDescription = null)
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("Semua", "Tinggi", "Sedang", "Rendah").forEach { tier ->
                            FilterChip(
                                selected = maturityFilter == tier,
                                onClick = { maturityFilter = tier },
                                label = { Text(tier) },
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                when (adminAssessmentsState) {
                    is UiState.Loading -> {
                        item { SectionLoadingCard("Memuat rekap penilaian semua pengguna...") }
                    }
                    is UiState.Error -> {
                        item {
                            SectionErrorCard(
                                title = "Gagal Memuat Rekap Admin",
                                message = adminAssessmentsState.message,
                                onRetry = onRetryAssessments
                            )
                        }
                    }
                    is UiState.Success -> {
                        val filtered = adminAssessmentsState.data.filter { item ->
                            val matchesSearch = searchQuery.isBlank() ||
                                item.userNama.contains(searchQuery, ignoreCase = true)
                            val matchesTier = maturityFilter == "Semua" ||
                                item.tingkat.equals(maturityFilter, ignoreCase = true)
                            matchesSearch && matchesTier
                        }

                        if (filtered.isEmpty()) {
                            item {
                                EnterpriseCard {
                                    Text(
                                        text = "Tidak Ada Data Penilaian",
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "Belum ada hasil penilaian yang cocok dengan filter pencarian Anda.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        } else {
                            items(filtered, key = { it.id }) { ass ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    AssessmentHistoryRow(
                                        assessment = ass,
                                        subtitleOverride = "${ass.userNama} • ${ScoringEngine.formatTimestamp(ass.createdAt)}",
                                        onClick = { onOpenAssessment(ass) }
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.End
                                ) {
                                    TextButton(
                                        onClick = { assessmentToDelete = ass },
                                        modifier = Modifier.heightIn(min = 48.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.DeleteOutline,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.error,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(Modifier.width(4.dp))
                                        Text(
                                            text = "Hapus",
                                            color = MaterialTheme.colorScheme.error
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // Tab Manajemen Soal
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = { showCreateDialog = true },
                            enabled = !isMutating,
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                                .testTag("add_question_button")
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Tambah Soal")
                        }
                        if (remoteQuestionsCount == 0) {
                            OutlinedButton(
                                onClick = onSeedDefaults,
                                enabled = !isMutating,
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("seed_questions_button")
                            ) {
                                Icon(Icons.Outlined.AutoFixHigh, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text("Muat 20 Soal")
                            }
                        }
                    }
                }

                if (remoteQuestionsCount == 0) {
                    item {
                        EnterpriseCard {
                            Text(
                                text = "Mode Starter Bank Aktif",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "Koleksi `questions` di Firestore masih kosong. Aplikasi otomatis memakai 20 soal bawaan. Tekan 'Muat 20 Soal' untuk menyimpannya ke Firestore agar bisa diedit.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = domainFilter == 0,
                            onClick = { domainFilter = 0 },
                            label = { Text("Semua Domain") },
                            modifier = Modifier.heightIn(min = 48.dp)
                        )
                        SecurityDomain.entries.forEach { dom ->
                            FilterChip(
                                selected = domainFilter == dom.id,
                                onClick = { domainFilter = dom.id },
                                label = { Text("${dom.id}. ${dom.nama}") },
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                when (questionsState) {
                    is UiState.Loading -> {
                        item { SectionLoadingCard("Memuat daftar soal...") }
                    }
                    is UiState.Error -> {
                        item {
                            SectionErrorCard(
                                title = "Gagal Memuat Soal",
                                message = questionsState.message,
                                onRetry = onRetryQuestions
                            )
                        }
                    }
                    is UiState.Success -> {
                        val list = questionsState.data.filter {
                            domainFilter == 0 || it.domainId.toInt() == domainFilter
                        }
                        items(list, key = { it.id }) { q ->
                            val isStarterOnly = remoteQuestionsCount == 0 && q.id.startsWith("default_")
                            EnterpriseCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "No. ${q.urutan} • ${q.domainNama}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    if (!isStarterOnly) {
                                        Row {
                                            IconButton(
                                                onClick = { editingQuestion = q },
                                                modifier = Modifier.size(48.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Edit,
                                                    contentDescription = "Edit pertanyaan"
                                                )
                                            }
                                            IconButton(
                                                onClick = { questionToDelete = q },
                                                modifier = Modifier.size(48.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.DeleteOutline,
                                                    contentDescription = "Hapus pertanyaan",
                                                    tint = MaterialTheme.colorScheme.error
                                                )
                                            }
                                        }
                                    }
                                }
                                Text(
                                    text = q.teksPertanyaan,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = "Rekomendasi: ${q.rekomendasi}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuestionEditorDialog(
    initial: AuditQuestion?,
    isSaving: Boolean,
    onDismiss: () -> Unit,
    onSave: (
        domainId: Int,
        domainNama: String,
        urutan: Int,
        teksPertanyaan: String,
        rekomendasi: String
    ) -> Unit
) {
    var selectedDomain by remember {
        mutableStateOf(SecurityDomain.fromId(initial?.domainId?.toInt() ?: 1))
    }
    var dropdownExpanded by remember { mutableStateOf(false) }
    var urutanText by remember { mutableStateOf((initial?.urutan ?: 1L).toString()) }
    var teksPertanyaan by remember { mutableStateOf(initial?.teksPertanyaan ?: "") }
    var rekomendasi by remember { mutableStateOf(initial?.rekomendasi ?: "") }
    var validationError by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = { if (!isSaving) onDismiss() },
        title = {
            Text(if (initial == null) "Tambah Pertanyaan Baru" else "Edit Pertanyaan")
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                ExposedDropdownMenuBox(
                    expanded = dropdownExpanded,
                    onExpandedChange = { dropdownExpanded = it }
                ) {
                    OutlinedTextField(
                        value = "${selectedDomain.id}. ${selectedDomain.nama}",
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Domain Keamanan") },
                        trailingIcon = {
                            ExposedDropdownMenuDefaults.TrailingIcon(expanded = dropdownExpanded)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                    )
                    ExposedDropdownMenu(
                        expanded = dropdownExpanded,
                        onDismissRequest = { dropdownExpanded = false }
                    ) {
                        SecurityDomain.entries.forEach { domain ->
                            DropdownMenuItem(
                                text = { Text("${domain.id}. ${domain.nama}") },
                                onClick = {
                                    selectedDomain = domain
                                    dropdownExpanded = false
                                }
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = urutanText,
                    onValueChange = { input ->
                        if (input.all { it.isDigit() } && input.length <= 2) {
                            urutanText = input
                        }
                    },
                    label = { Text("Urutan Soal (1–50)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = teksPertanyaan,
                    onValueChange = { teksPertanyaan = it },
                    label = { Text("Teks Pertanyaan (min. 5 karakter)") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = rekomendasi,
                    onValueChange = { rekomendasi = it },
                    label = { Text("Rekomendasi Perbaikan (min. 5 karakter)") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )

                if (validationError != null) {
                    Text(
                        text = validationError ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val urutan = urutanText.toIntOrNull()
                    val cleanTeks = teksPertanyaan.trim()
                    val cleanRekom = rekomendasi.trim()
                    when {
                        urutan == null || urutan !in 1..50 ->
                            validationError = "Urutan harus berupa angka antara 1 sampai 50."
                        cleanTeks.length !in 5..500 ->
                            validationError = "Teks pertanyaan harus antara 5 sampai 500 karakter."
                        cleanRekom.length !in 5..800 ->
                            validationError = "Rekomendasi harus antara 5 sampai 800 karakter."
                        else -> {
                            validationError = null
                            onSave(
                                selectedDomain.id,
                                selectedDomain.nama,
                                urutan,
                                cleanTeks,
                                cleanRekom
                            )
                        }
                    }
                },
                enabled = !isSaving,
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text(if (isSaving) "Menyimpan..." else "Simpan")
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                enabled = !isSaving,
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text("Batal")
            }
        }
    )
}
