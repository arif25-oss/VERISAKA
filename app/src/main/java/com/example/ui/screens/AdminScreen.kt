package com.example.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.ScoringEngine
import com.example.model.AuditQuestion
import com.example.model.MaturityLevel
import com.example.model.QuestionOption
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.example.model.UiState
import com.example.model.defaultQuestionOptions
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

private data class EditableOptionDraft(
    val key: String,
    val label: String,
    val description: String,
    val scoreText: String
)

/**
 * Panel Admin khusus pengguna dengan role `admin` untuk memantau rekap penilaian seluruh pengguna
 * serta mengelola (tambah/ubah soal & opsi jawaban dinamis/hapus/muat standar) bank soal aktif.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AdminScreen(
    adminAssessmentsState: UiState<List<SecurityAssessment>>,
    questionsState: UiState<List<AuditQuestion>>,
    remoteQuestionsCount: Int,
    missingDefaultQuestionsCount: Int,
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
        options: List<QuestionOption>,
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

    val suggestedNextUrutan = remember(questionsState) {
        val currentList = (questionsState as? UiState.Success)?.data.orEmpty()
        ((currentList.maxOfOrNull { it.urutan.toInt() } ?: 0) + 1).coerceIn(1, 50)
    }

    if (showCreateDialog || editingQuestion != null) {
        QuestionEditorDialog(
            initial = editingQuestion,
            defaultUrutan = suggestedNextUrutan,
            isSaving = isMutating,
            onDismiss = {
                showCreateDialog = false
                editingQuestion = null
            },
            onSave = { domainId, domainNama, urutan, teks, rekom, options ->
                onSaveQuestion(
                    editingQuestion?.id,
                    domainId,
                    domainNama,
                    urutan,
                    teks,
                    rekom,
                    options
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
            message = "Pertanyaan No. ${q.urutan} (${q.domainNama}) akan dihapus dari bank soal aktif.",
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

        AnimatedContent(
            targetState = selectedTab,
            transitionSpec = {
                fadeIn(tween(220, easing = FastOutSlowInEasing))
                    .togetherWith(fadeOut(tween(160)))
            },
            label = "adminTabContent"
        ) { tabIndex ->
        if (tabIndex == 0) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (adminAssessmentsState is UiState.Success && adminAssessmentsState.data.isNotEmpty()) {
                    item(key = "admin_recap_stats") {
                        AdminRecapStatsCard(assessments = adminAssessmentsState.data)
                    }
                }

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
                                Box(modifier = Modifier.animateItem()) {
                                    AssessmentHistoryRow(
                                        assessment = ass,
                                        subtitleOverride = "${ass.userNama} • ${ScoringEngine.formatTimestamp(ass.createdAt)}",
                                        onClick = { onOpenAssessment(ass) },
                                        onDelete = { assessmentToDelete = ass }
                                    )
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
                        if (missingDefaultQuestionsCount > 0) {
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
                                Text("Muat $missingDefaultQuestionsCount Soal")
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
                                text = "Bank soal tersimpan masih kosong. Anda dapat langsung menekan ikon Edit pada soal di bawah untuk menyimpannya, atau tekan 'Muat $missingDefaultQuestionsCount Soal' untuk memuat seluruh soal standar.",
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
                            val activeOptions = remember(q.id, q.options) { q.resolvedOptions() }
                            Box(modifier = Modifier.animateItem()) {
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
                                    Row {
                                        IconButton(
                                            onClick = { editingQuestion = q },
                                            modifier = Modifier
                                                .size(48.dp)
                                                .testTag("edit_question_${q.id}")
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.Edit,
                                                contentDescription = "Edit pertanyaan"
                                            )
                                        }
                                        if (!isStarterOnly) {
                                            IconButton(
                                                onClick = { questionToDelete = q },
                                                modifier = Modifier
                                                    .size(48.dp)
                                                    .testTag("delete_question_${q.id}")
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
                                    text = "Opsi: ${activeOptions.joinToString(" · ") { "${it.label} (${it.score})" }}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.secondary
                                )
                                Spacer(Modifier.height(4.dp))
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
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AdminRecapStatsCard(assessments: List<SecurityAssessment>) {
    val auditColors = LocalAuditColors.current
    val total = assessments.size
    val avgScore = remember(assessments) {
        assessments.map { it.skorTotal }.average()
    }
    val tinggiCount = remember(assessments) {
        assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.TINGGI }
    }
    val sedangCount = remember(assessments) {
        assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.SEDANG }
    }
    val rendahCount = remember(assessments) {
        assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.RENDAH }
    }
    val avgColor = when (MaturityLevel.fromScore(avgScore)) {
        MaturityLevel.TINGGI -> auditColors.tinggiText
        MaturityLevel.SEDANG -> auditColors.sedangText
        MaturityLevel.RENDAH -> auditColors.rendahText
    }

    EnterpriseCard {
        Text(
            text = "RINGKASAN STATISTIK ORGANISASI",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Total Penilaian",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = total.toString(),
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Rata-rata Skor",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "${ScoringEngine.formatScore(avgScore)}%",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                        color = avgColor
                    )
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        HorizontalDivider(color = auditColors.border)
        Spacer(Modifier.height(10.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AdminTierPill("$tinggiCount Tinggi", auditColors.tinggiContainer, auditColors.tinggiText)
            AdminTierPill("$sedangCount Sedang", auditColors.sedangContainer, auditColors.sedangText)
            AdminTierPill("$rendahCount Rendah", auditColors.rendahContainer, auditColors.rendahText)
        }
    }
}

@Composable
private fun AdminTierPill(
    label: String,
    containerColor: androidx.compose.ui.graphics.Color,
    contentColor: androidx.compose.ui.graphics.Color
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuestionEditorDialog(
    initial: AuditQuestion?,
    defaultUrutan: Int,
    isSaving: Boolean,
    onDismiss: () -> Unit,
    onSave: (
        domainId: Int,
        domainNama: String,
        urutan: Int,
        teksPertanyaan: String,
        rekomendasi: String,
        options: List<QuestionOption>
    ) -> Unit
) {
    var selectedDomain by remember(initial?.id) {
        mutableStateOf(SecurityDomain.fromId(initial?.domainId?.toInt() ?: 1))
    }
    var dropdownExpanded by remember { mutableStateOf(false) }
    var urutanText by remember(initial?.id) {
        mutableStateOf((initial?.urutan?.toInt() ?: defaultUrutan).toString())
    }
    var teksPertanyaan by remember(initial?.id) { mutableStateOf(initial?.teksPertanyaan ?: "") }
    var rekomendasi by remember(initial?.id) { mutableStateOf(initial?.rekomendasi ?: "") }
    var optionsDraft by remember(initial?.id) {
        val base = initial?.resolvedOptions() ?: defaultQuestionOptions()
        mutableStateOf(
            base.mapIndexed { idx, opt ->
                EditableOptionDraft(
                    key = opt.key.ifBlank { "opt_${idx + 1}" },
                    label = opt.label,
                    description = opt.description,
                    scoreText = opt.score.toString()
                )
            }
        )
    }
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

                HorizontalDivider(color = LocalAuditColors.current.border)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Opsi Jawaban (${optionsDraft.size}/5)",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Minimal 2, maksimal 5 pilihan (skor 0–100)",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (optionsDraft.size < 5) {
                        OutlinedButton(
                            onClick = {
                                val nextIndex = optionsDraft.size + 1
                                optionsDraft = optionsDraft + EditableOptionDraft(
                                    key = "opt_${System.currentTimeMillis().toString().takeLast(6)}_$nextIndex",
                                    label = "",
                                    description = "",
                                    scoreText = "50"
                                )
                            },
                            enabled = !isSaving,
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("add_answer_option_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(4.dp))
                            Text("Tambah")
                        }
                    }
                }

                optionsDraft.forEachIndexed { index, draft ->
                    Surface(
                        shape = MaterialTheme.shapes.small,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                        border = BorderStroke(1.dp, LocalAuditColors.current.border)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Pilihan ${index + 1}",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                if (optionsDraft.size > 2) {
                                    IconButton(
                                        onClick = {
                                            optionsDraft = optionsDraft.toMutableList().apply {
                                                removeAt(index)
                                            }
                                        },
                                        enabled = !isSaving,
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("remove_answer_option_$index")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.DeleteOutline,
                                            contentDescription = "Hapus opsi ${index + 1}",
                                            tint = MaterialTheme.colorScheme.error
                                        )
                                    }
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedTextField(
                                    value = draft.label,
                                    onValueChange = { value ->
                                        if (value.length <= 60) {
                                            optionsDraft = optionsDraft.toMutableList().apply {
                                                set(index, draft.copy(label = value))
                                            }
                                        }
                                    },
                                    label = { Text("Label") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1.6f)
                                )
                                OutlinedTextField(
                                    value = draft.scoreText,
                                    onValueChange = { value ->
                                        if (value.all { it.isDigit() } && value.length <= 3) {
                                            optionsDraft = optionsDraft.toMutableList().apply {
                                                set(index, draft.copy(scoreText = value))
                                            }
                                        }
                                    },
                                    label = { Text("Skor") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true,
                                    modifier = Modifier.weight(0.9f)
                                )
                            }

                            OutlinedTextField(
                                value = draft.description,
                                onValueChange = { value ->
                                    if (value.length <= 140) {
                                        optionsDraft = optionsDraft.toMutableList().apply {
                                            set(index, draft.copy(description = value))
                                        }
                                    }
                                },
                                label = { Text("Keterangan (opsional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }

                AnimatedVisibility(visible = validationError != null) {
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
                    val usedKeys = mutableSetOf<String>()
                    var optionValidationMsg: String? = null

                    val validatedOptions = optionsDraft.mapIndexedNotNull { idx, item ->
                        val cleanLabel = item.label.trim()
                        val cleanDesc = item.description.trim()
                        val parsedScore = item.scoreText.toIntOrNull()
                        when {
                            cleanLabel.isEmpty() || cleanLabel.length > 60 -> {
                                optionValidationMsg = "Label pilihan ${idx + 1} wajib diisi (1–60 karakter)."
                                null
                            }
                            cleanDesc.length > 140 -> {
                                optionValidationMsg = "Keterangan pilihan ${idx + 1} maksimal 140 karakter."
                                null
                            }
                            parsedScore == null || parsedScore !in 0..100 -> {
                                optionValidationMsg = "Skor pilihan ${idx + 1} harus antara 0 sampai 100."
                                null
                            }
                            else -> {
                                val rawKey = item.key.trim().take(24)
                                val safeKey = if (rawKey.isNotEmpty() && usedKeys.add(rawKey)) {
                                    rawKey
                                } else {
                                    var candidate = "opt_${idx + 1}"
                                    var counter = idx + 1
                                    while (!usedKeys.add(candidate)) {
                                        counter++
                                        candidate = "opt_$counter"
                                    }
                                    candidate
                                }
                                QuestionOption(
                                    key = safeKey,
                                    label = cleanLabel,
                                    description = cleanDesc,
                                    score = parsedScore.toLong()
                                )
                            }
                        }
                    }

                    when {
                        urutan == null || urutan !in 1..50 ->
                            validationError = "Urutan harus berupa angka antara 1 sampai 50."
                        cleanTeks.length !in 5..500 ->
                            validationError = "Teks pertanyaan harus antara 5 sampai 500 karakter."
                        cleanRekom.length !in 5..800 ->
                            validationError = "Rekomendasi harus antara 5 sampai 800 karakter."
                        optionsDraft.size !in 2..5 ->
                            validationError = "Pertanyaan harus memiliki 2 sampai 5 opsi jawaban."
                        optionValidationMsg != null ->
                            validationError = optionValidationMsg
                        else -> {
                            validationError = null
                            onSave(
                                selectedDomain.id,
                                selectedDomain.nama,
                                urutan,
                                cleanTeks,
                                cleanRekom,
                                validatedOptions
                            )
                        }
                    }
                },
                enabled = !isSaving,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("save_question_button")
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
