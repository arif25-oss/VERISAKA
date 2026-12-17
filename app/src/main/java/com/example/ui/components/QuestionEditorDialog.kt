package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.model.AuditQuestion
import com.example.model.QuestionOption
import com.example.model.SecurityDomain
import com.example.model.defaultQuestionOptions
import com.example.ui.theme.LocalAuditColors

// =============================================================================
// MODEL DRAF LOKAL & DIALOG EDITOR ADAPTIF
// =============================================================================

/**
 * State draf sementara untuk satu opsi jawaban saat disunting di formulir editor pertanyaan.
 */
private data class EditableOptionDraft(
    val key: String,
    val label: String,
    val description: String,
    val scoreText: String
)

/**
 * Editor pertanyaan adaptif untuk Panel Admin:
 * - Ponsel (`< 600.dp`): Full-Screen Dialog agar formulir dan 2–5 opsi jawaban tampil lega dan tidak sempit.
 * - Tablet/Desktop (`>= 600.dp`): Modal lebar 2 kolom dengan header & tombol aksi tetap (sticky).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuestionEditorDialog(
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

    val titleText = if (initial == null) "Tambah Pertanyaan" else "Edit Pertanyaan"

    /**
     * Memvalidasi urutan, teks pertanyaan, rekomendasi, serta 2–5 opsi jawaban (termasuk
     * keunikan kunci opsi) sebelum meneruskan data terbersihkan ke callback [onSave].
     */
    fun validateAndSubmit() {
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
                validationError = "Urutan soal harus berupa angka antara 1 sampai 50."
            cleanTeks.length !in 5..500 ->
                validationError = "Teks pertanyaan minimal 5 karakter dan maksimal 500 karakter."
            cleanRekom.length !in 5..800 ->
                validationError = "Rekomendasi perbaikan minimal 5 karakter dan maksimal 800 karakter."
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
    }

    Dialog(
        onDismissRequest = { if (!isSaving) onDismiss() },
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = !isSaving,
            dismissOnClickOutside = !isSaving
        )
    ) {
        BoxWithConstraints(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            val isCompact = maxWidth < 600.dp
            val useTwoColumnFields = maxWidth >= 560.dp
            val auditColors = LocalAuditColors.current

            if (isCompact) {
                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    contentWindowInsets = WindowInsets.safeDrawing,
                    topBar = {
                        Column {
                            TopAppBar(
                                colors = TopAppBarDefaults.topAppBarColors(
                                    containerColor = MaterialTheme.colorScheme.surface
                                ),
                                navigationIcon = {
                                    IconButton(
                                        onClick = { if (!isSaving) onDismiss() },
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("close_question_editor_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.Close,
                                            contentDescription = "Tutup editor pertanyaan"
                                        )
                                    }
                                },
                                title = {
                                    Text(
                                        text = titleText,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                },
                                actions = {
                                    Button(
                                        onClick = { validateAndSubmit() },
                                        enabled = !isSaving,
                                        modifier = Modifier
                                            .padding(end = 8.dp)
                                            .heightIn(min = 48.dp)
                                            .testTag("save_question_button")
                                    ) {
                                        if (isSaving) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                strokeWidth = 2.dp,
                                                color = MaterialTheme.colorScheme.onPrimary
                                            )
                                            Spacer(Modifier.width(6.dp))
                                        }
                                        Text(if (isSaving) "Menyimpan..." else "Simpan")
                                    }
                                }
                            )
                            HorizontalDivider(color = auditColors.border)
                        }
                    }
                ) { innerPadding ->
                    QuestionEditorFormBody(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                            .imePadding()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp, vertical = 16.dp),
                        useTwoColumnFields = false,
                        selectedDomain = selectedDomain,
                        onDomainSelect = { selectedDomain = it },
                        dropdownExpanded = dropdownExpanded,
                        onDropdownExpandedChange = { dropdownExpanded = it },
                        urutanText = urutanText,
                        onUrutanChange = { urutanText = it; validationError = null },
                        teksPertanyaan = teksPertanyaan,
                        onTeksChange = { teksPertanyaan = it; validationError = null },
                        rekomendasi = rekomendasi,
                        onRekomendasiChange = { rekomendasi = it; validationError = null },
                        optionsDraft = optionsDraft,
                        onOptionsChange = { optionsDraft = it; validationError = null },
                        isSaving = isSaving,
                        validationError = validationError
                    )
                }
            } else {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, auditColors.border),
                    tonalElevation = 0.dp,
                    modifier = Modifier
                        .padding(24.dp)
                        .fillMaxWidth()
                        .widthIn(max = 720.dp)
                        .heightIn(max = maxHeight * 0.9f)
                        .imePadding()
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        // Header Modal Tetap
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = titleText,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Lengkapi butir audit dan konfigurasi 2–5 opsi jawaban beserta skor.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(
                                onClick = { if (!isSaving) onDismiss() },
                                modifier = Modifier
                                    .size(48.dp)
                                    .testTag("close_question_editor_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Close,
                                    contentDescription = "Tutup editor pertanyaan"
                                )
                            }
                        }
                        HorizontalDivider(color = auditColors.border)

                        // Konten Scrollable
                        QuestionEditorFormBody(
                            modifier = Modifier
                                .weight(1f, fill = false)
                                .fillMaxWidth()
                                .verticalScroll(rememberScrollState())
                                .padding(horizontal = 20.dp, vertical = 16.dp),
                            useTwoColumnFields = useTwoColumnFields,
                            selectedDomain = selectedDomain,
                            onDomainSelect = { selectedDomain = it },
                            dropdownExpanded = dropdownExpanded,
                            onDropdownExpandedChange = { dropdownExpanded = it },
                            urutanText = urutanText,
                            onUrutanChange = { urutanText = it; validationError = null },
                            teksPertanyaan = teksPertanyaan,
                            onTeksChange = { teksPertanyaan = it; validationError = null },
                            rekomendasi = rekomendasi,
                            onRekomendasiChange = { rekomendasi = it; validationError = null },
                            optionsDraft = optionsDraft,
                            onOptionsChange = { optionsDraft = it; validationError = null },
                            isSaving = isSaving,
                            validationError = validationError
                        )

                        HorizontalDivider(color = auditColors.border)

                        // Footer Aksi Tetap
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.End,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            TextButton(
                                onClick = onDismiss,
                                enabled = !isSaving,
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Text("Batal")
                            }
                            Spacer(Modifier.width(10.dp))
                            Button(
                                onClick = { validateAndSubmit() },
                                enabled = !isSaving,
                                modifier = Modifier
                                    .heightIn(min = 48.dp)
                                    .testTag("save_question_button")
                            ) {
                                if (isSaving) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp,
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                Text(if (isSaving) "Menyimpan..." else "Simpan Pertanyaan")
                            }
                        }
                    }
                }
            }
        }
    }
}

// =============================================================================
// ISI FORMULIR PERTANYAAN & PEMILIH DOMAIN KEAMANAN
// =============================================================================

/**
 * Badan formulir pertanyaan yang dipakai bersama oleh mode layar penuh ponsel dan modal tablet/desktop,
 * mengatur susunan 1/2 kolom untuk domain & urutan serta daftar dinamis 2–5 opsi jawaban.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuestionEditorFormBody(
    modifier: Modifier,
    useTwoColumnFields: Boolean,
    selectedDomain: SecurityDomain,
    onDomainSelect: (SecurityDomain) -> Unit,
    dropdownExpanded: Boolean,
    onDropdownExpandedChange: (Boolean) -> Unit,
    urutanText: String,
    onUrutanChange: (String) -> Unit,
    teksPertanyaan: String,
    onTeksChange: (String) -> Unit,
    rekomendasi: String,
    onRekomendasiChange: (String) -> Unit,
    optionsDraft: List<EditableOptionDraft>,
    onOptionsChange: (List<EditableOptionDraft>) -> Unit,
    isSaving: Boolean,
    validationError: String?
) {
    val auditColors = LocalAuditColors.current

    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = "INFORMASI PERTANYAAN",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.primary
        )

        if (useTwoColumnFields) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Top
            ) {
                Box(modifier = Modifier.weight(1.75f)) {
                    DomainDropdownField(
                        selectedDomain = selectedDomain,
                        expanded = dropdownExpanded,
                        onExpandedChange = onDropdownExpandedChange,
                        onSelect = onDomainSelect
                    )
                }
                OutlinedTextField(
                    value = urutanText,
                    onValueChange = { input ->
                        if (input.all { it.isDigit() } && input.length <= 2) {
                            onUrutanChange(input)
                        }
                    },
                    label = { Text("Urutan (1–50)") },
                    placeholder = { Text("21") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(0.75f)
                )
            }
        } else {
            DomainDropdownField(
                selectedDomain = selectedDomain,
                expanded = dropdownExpanded,
                onExpandedChange = onDropdownExpandedChange,
                onSelect = onDomainSelect
            )
            OutlinedTextField(
                value = urutanText,
                onValueChange = { input ->
                    if (input.all { it.isDigit() } && input.length <= 2) {
                        onUrutanChange(input)
                    }
                },
                label = { Text("Urutan Soal (1–50)") },
                placeholder = { Text("Contoh: 21") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        }

        OutlinedTextField(
            value = teksPertanyaan,
            onValueChange = onTeksChange,
            label = { Text("Teks Pertanyaan") },
            placeholder = { Text("Contoh: Apakah organisasi menerapkan autentikasi multi-faktor (MFA) pada sistem utama?") },
            supportingText = { Text("${teksPertanyaan.trim().length}/500 karakter (minimal 5)") },
            minLines = 2,
            maxLines = 5,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = rekomendasi,
            onValueChange = onRekomendasiChange,
            label = { Text("Rekomendasi Perbaikan") },
            placeholder = { Text("Contoh: Aktifkan MFA berbasis aplikasi autentikator untuk seluruh akun admin dan pengguna.") },
            supportingText = { Text("${rekomendasi.trim().length}/800 karakter (minimal 5)") },
            minLines = 2,
            maxLines = 5,
            modifier = Modifier.fillMaxWidth()
        )

        HorizontalDivider(color = auditColors.border)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Opsi Jawaban (${optionsDraft.size}/5)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Minimal 2, maksimal 5 pilihan dengan bobot skor 0–100.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            if (optionsDraft.size < 5) {
                OutlinedButton(
                    onClick = {
                        val nextIndex = optionsDraft.size + 1
                        onOptionsChange(
                            optionsDraft + EditableOptionDraft(
                                key = "opt_${System.currentTimeMillis().toString().takeLast(6)}_$nextIndex",
                                label = "",
                                description = "",
                                scoreText = "50"
                            )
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

        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            optionsDraft.forEachIndexed { index, draft ->
                Column(
                    modifier = Modifier.fillMaxWidth(),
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
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        if (optionsDraft.size > 2) {
                            IconButton(
                                onClick = {
                                    onOptionsChange(
                                        optionsDraft.toMutableList().apply { removeAt(index) }
                                    )
                                },
                                enabled = !isSaving,
                                modifier = Modifier
                                    .size(48.dp)
                                    .testTag("remove_answer_option_$index")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = "Hapus pilihan ${index + 1}",
                                    tint = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedTextField(
                            value = draft.label,
                            onValueChange = { value ->
                                if (value.length <= 60) {
                                    onOptionsChange(
                                        optionsDraft.toMutableList().apply {
                                            set(index, draft.copy(label = value))
                                        }
                                    )
                                }
                            },
                            label = { Text("Label Jawaban") },
                            placeholder = { Text("Contoh: Ya / Sebagian / Tidak") },
                            singleLine = true,
                            modifier = Modifier.weight(1.7f)
                        )
                        OutlinedTextField(
                            value = draft.scoreText,
                            onValueChange = { value ->
                                if (value.all { it.isDigit() } && value.length <= 3) {
                                    onOptionsChange(
                                        optionsDraft.toMutableList().apply {
                                            set(index, draft.copy(scoreText = value))
                                        }
                                    )
                                }
                            },
                            label = { Text("Skor") },
                            placeholder = { Text("100") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(0.8f)
                        )
                    }

                    OutlinedTextField(
                        value = draft.description,
                        onValueChange = { value ->
                            if (value.length <= 140) {
                                onOptionsChange(
                                    optionsDraft.toMutableList().apply {
                                        set(index, draft.copy(description = value))
                                    }
                                )
                            }
                        },
                        label = { Text("Keterangan Singkat (opsional)") },
                        placeholder = { Text("Contoh: Diterapkan menyeluruh dan terdokumentasi.") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                if (index < optionsDraft.lastIndex) {
                    HorizontalDivider(
                        color = auditColors.border.copy(alpha = 0.7f),
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }
            }
        }

        AnimatedVisibility(visible = validationError != null) {
            InlineErrorBanner(message = validationError.orEmpty())
        }

        Spacer(Modifier.height(8.dp))
    }
}

/**
 * Dropdown read-only Material 3 untuk memilih satu dari 5 pilar [SecurityDomain].
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DomainDropdownField(
    selectedDomain: SecurityDomain,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
    onSelect: (SecurityDomain) -> Unit
) {
    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = onExpandedChange
    ) {
        OutlinedTextField(
            value = "${selectedDomain.id}. ${selectedDomain.nama}",
            onValueChange = {},
            readOnly = true,
            label = { Text("Domain Keamanan") },
            trailingIcon = {
                ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded)
            },
            modifier = Modifier
                .fillMaxWidth()
                .menuAnchor(MenuAnchorType.PrimaryNotEditable)
        )
        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { onExpandedChange(false) }
        ) {
            SecurityDomain.entries.forEach { domain ->
                DropdownMenuItem(
                    text = { Text("${domain.id}. ${domain.nama}") },
                    onClick = {
                        onSelect(domain)
                        onExpandedChange(false)
                    }
                )
            }
        }
    }
}
