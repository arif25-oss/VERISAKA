package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.model.AuditQuestion
import com.example.model.QuestionOption
import com.example.model.SecurityDomain
import com.example.model.UiState
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle
import kotlinx.coroutines.launch

// =============================================================================
// LAYAR KUESIONER AUDIT 5 PILAR & FILTER DOMAIN
// =============================================================================

/**
 * Halaman Kuesioner 5 Domain dengan kartu pilihan jawaban dinamis per pertanyaan,
 * filter per domain, indikator progres, dan validasi kelengkapan sebelum submit.
 */
@Composable
fun QuestionnaireScreen(
    questionsState: UiState<List<AuditQuestion>>,
    selectedAnswers: Map<String, QuestionOption>,
    isSubmitting: Boolean,
    onRetryQuestions: () -> Unit,
    onSelectAnswer: (String, QuestionOption) -> Unit,
    onSubmit: (List<AuditQuestion>) -> Unit,
    onBack: () -> Unit
) {
    var selectedDomainFilter by remember { mutableIntStateOf(0) } // 0 = Semua domain
    var showValidationWarning by remember { mutableStateOf(false) }
    var showExitConfirmDialog by remember { mutableStateOf(false) }
    var pendingScrollQuestionId by remember { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()
    val coroutineScope = rememberCoroutineScope()

    val cappedQuestions = (questionsState as? UiState.Success)?.data?.take(50).orEmpty()
    val totalCount = cappedQuestions.size
    val answeredCount = cappedQuestions.count { selectedAnswers.containsKey(it.id) }

    val handleBackRequest: () -> Unit = {
        if (answeredCount > 0 && !isSubmitting) {
            showExitConfirmDialog = true
        } else {
            onBack()
        }
    }

    BackHandler(onBack = handleBackRequest)

    if (showExitConfirmDialog) {
        ConfirmActionDialog(
            title = "Keluar dari Kuesioner?",
            message = "Anda sudah menjawab $answeredCount dari $totalCount pertanyaan. Progres yang belum dikirim akan hilang jika kembali ke Dashboard.",
            confirmLabel = "Keluar",
            isDestructive = true,
            onConfirm = {
                showExitConfirmDialog = false
                onBack()
            },
            onDismiss = { showExitConfirmDialog = false }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
    ) {
        // Top header dengan tombol kembali & progres
        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, LocalAuditColors.current.border)
        ) {
            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = handleBackRequest,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("questionnaire_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = "Kembali ke Dashboard"
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Kuesioner Keamanan Informasi",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "$answeredCount dari $totalCount pertanyaan terjawab",
                            style = TabularScoreStyle.copy(
                                fontSize = MaterialTheme.typography.bodySmall.fontSize,
                                fontWeight = FontWeight.Medium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        )
                    }
                }

                if (questionsState is UiState.Success && cappedQuestions.isNotEmpty()) {
                    val targetProgress = answeredCount.toFloat() / totalCount.toFloat()
                    val animatedProgress by animateFloatAsState(
                        targetValue = targetProgress,
                        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
                        label = "questionnaireProgress"
                    )
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { animatedProgress },
                        strokeCap = StrokeCap.Round,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(7.dp)
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = selectedDomainFilter == 0,
                            onClick = { selectedDomainFilter = 0 },
                            label = { Text("Semua ($totalCount)") },
                            modifier = Modifier.heightIn(min = 48.dp)
                        )
                        SecurityDomain.entries.forEach { domain ->
                            val domainQs = cappedQuestions.filter { it.domainId.toInt() == domain.id }
                            if (domainQs.isNotEmpty()) {
                                val done = domainQs.count { selectedAnswers.containsKey(it.id) }
                                FilterChip(
                                    selected = selectedDomainFilter == domain.id,
                                    onClick = { selectedDomainFilter = domain.id },
                                    label = { Text("${domain.id}. ${domain.nama} ($done/${domainQs.size})") },
                                    modifier = Modifier.heightIn(min = 48.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        when (questionsState) {
            is UiState.Loading -> {
                Column(modifier = Modifier.padding(16.dp)) {
                    SectionLoadingCard("Memuat daftar pertanyaan audit...")
                }
            }
            is UiState.Error -> {
                Column(modifier = Modifier.padding(16.dp)) {
                    SectionErrorCard(
                        title = "Gagal Memuat Pertanyaan",
                        message = questionsState.message,
                        onRetry = onRetryQuestions
                    )
                }
            }
            is UiState.Success -> {
                val allQuestions = cappedQuestions
                val visibleQuestions = if (selectedDomainFilter == 0) {
                    allQuestions
                } else {
                    allQuestions.filter { it.domainId.toInt() == selectedDomainFilter }
                }

                LaunchedEffect(pendingScrollQuestionId, selectedDomainFilter, visibleQuestions) {
                    val targetId = pendingScrollQuestionId ?: return@LaunchedEffect
                    if (selectedDomainFilter != 0) return@LaunchedEffect
                    val idx = visibleQuestions.indexOfFirst { it.id == targetId }
                    if (idx >= 0) {
                        // Indeks +1 karena item banner validation_warning berada di indeks 0
                        listState.animateScrollToItem(idx + 1)
                    }
                    pendingScrollQuestionId = null
                }

                LazyColumn(
                    state = listState,
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    item(key = "validation_warning") {
                        val missingCount = allQuestions.count { !selectedAnswers.containsKey(it.id) }
                        AnimatedVisibility(
                            visible = showValidationWarning && missingCount > 0,
                            enter = expandVertically(tween(220)) + fadeIn(tween(220)),
                            exit = shrinkVertically(tween(180)) + fadeOut(tween(150))
                        ) {
                            val auditColors = LocalAuditColors.current
                            EnterpriseCard(
                                containerColor = auditColors.sedangContainer.copy(alpha = 0.45f),
                                borderColor = auditColors.sedangText.copy(alpha = 0.5f)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.WarningAmber,
                                        contentDescription = null,
                                        tint = auditColors.sedangText
                                    )
                                    Text(
                                        text = "Masih ada $missingCount pertanyaan yang belum dijawab. Lengkapi semua pertanyaan sebelum mengirim.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }
                        }
                    }

                    items(visibleQuestions, key = { it.id }) { question ->
                        Box(modifier = Modifier.animateItem()) {
                            QuestionRadioCard(
                                question = question,
                                selectedOption = selectedAnswers[question.id],
                                highlightMissing = showValidationWarning && !selectedAnswers.containsKey(question.id),
                                onSelect = { option ->
                                    showValidationWarning = false
                                    onSelectAnswer(question.id, option)
                                }
                            )
                        }
                    }

                    item {
                        val domainsWithQuestions = SecurityDomain.entries.filter { dom ->
                            allQuestions.any { it.domainId.toInt() == dom.id }
                        }
                        val currentDomainIndex = domainsWithQuestions.indexOfFirst { it.id == selectedDomainFilter }
                        val nextDomain = if (selectedDomainFilter != 0 && currentDomainIndex in 0 until domainsWithQuestions.lastIndex) {
                            domainsWithQuestions[currentDomainIndex + 1]
                        } else {
                            null
                        }

                        Spacer(Modifier.height(8.dp))
                        if (nextDomain != null) {
                            OutlinedButton(
                                onClick = {
                                    selectedDomainFilter = nextDomain.id
                                    coroutineScope.launch { listState.animateScrollToItem(0) }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                                    .testTag("next_pillar_button")
                            ) {
                                Text("Lanjut ke Pilar ${nextDomain.id}: ${nextDomain.nama}")
                                Spacer(Modifier.width(8.dp))
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Spacer(Modifier.height(10.dp))
                        }
                        Button(
                            onClick = {
                                val firstMissingQuestion = allQuestions.firstOrNull {
                                    !selectedAnswers.containsKey(it.id)
                                }
                                if (firstMissingQuestion != null) {
                                    showValidationWarning = true
                                    selectedDomainFilter = 0
                                    pendingScrollQuestionId = firstMissingQuestion.id
                                } else {
                                    onSubmit(allQuestions)
                                }
                            },
                            enabled = !isSubmitting && allQuestions.isNotEmpty(),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 52.dp)
                                .testTag("submit_assessment_button")
                        ) {
                            if (isSubmitting) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    strokeWidth = 2.dp
                                )
                                Spacer(Modifier.width(10.dp))
                                Text("Menyimpan Hasil Penilaian...")
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.CheckCircle,
                                    contentDescription = null,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text("Selesaikan & Hitung Skor")
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }
}

// =============================================================================
// KARTU PERTANYAAN & OPSI JAWABAN DINAMIS
// =============================================================================

/**
 * Kartu satu butir pertanyaan kuesioner yang merender 2–5 pilihan jawaban radio dengan bobot skor
 * dan menyorot garis tepi peringatan apabila soal terlewat saat validasi kirim.
 */
@Composable
private fun QuestionRadioCard(
    question: AuditQuestion,
    selectedOption: QuestionOption?,
    highlightMissing: Boolean,
    onSelect: (QuestionOption) -> Unit
) {
    val auditColors = LocalAuditColors.current
    val options = remember(question.id, question.options) { question.resolvedOptions() }
    val borderColor = if (highlightMissing) {
        auditColors.sedangText
    } else {
        auditColors.border
    }

    EnterpriseCard(borderColor = borderColor) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                shape = MaterialTheme.shapes.small
            ) {
                Text(
                    text = "${question.domainId}. ${question.domainNama}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }
            Text(
                text = "No. ${question.urutan}",
                style = TabularScoreStyle.copy(
                    fontSize = MaterialTheme.typography.labelMedium.fontSize,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            )
        }

        Spacer(Modifier.height(10.dp))
        Text(
            text = question.teksPertanyaan,
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onSurface
        )
        Spacer(Modifier.height(12.dp))

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            options.forEachIndexed { idx, option ->
                val optionTagKey = option.key.ifBlank { "opt_$idx" }
                val isSelected = selectedOption != null && (
                    (option.key.isNotBlank() && selectedOption.key == option.key) ||
                        (selectedOption.label == option.label && selectedOption.score == option.score)
                )
                val interactionSource = remember { MutableInteractionSource() }
                val isPressed by interactionSource.collectIsPressedAsState()
                val optionScale by animateFloatAsState(
                    targetValue = if (isPressed) 0.985f else 1f,
                    animationSpec = tween(110, easing = FastOutSlowInEasing),
                    label = "optionScale"
                )
                val cardBg by animateColorAsState(
                    targetValue = if (isSelected) {
                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                    } else {
                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
                    },
                    animationSpec = tween(200),
                    label = "optionBg"
                )
                val cardBorder by animateColorAsState(
                    targetValue = if (isSelected) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        auditColors.border
                    },
                    animationSpec = tween(200),
                    label = "optionBorder"
                )
                val borderWidth by animateDpAsState(
                    targetValue = if (isSelected) 1.5.dp else 1.dp,
                    animationSpec = tween(180),
                    label = "optionBorderWidth"
                )

                Surface(
                    onClick = { onSelect(option) },
                    interactionSource = interactionSource,
                    shape = MaterialTheme.shapes.small,
                    color = cardBg,
                    border = BorderStroke(borderWidth, cardBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .graphicsLayer {
                            scaleX = optionScale
                            scaleY = optionScale
                        }
                        .testTag("option_${question.id}_$optionTagKey")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            RadioButton(
                                selected = isSelected,
                                onClick = null
                            )
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Text(
                                    text = option.label,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                if (option.description.isNotBlank()) {
                                    Text(
                                        text = option.description,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "${option.score}",
                            style = TabularScoreStyle.copy(
                                fontSize = MaterialTheme.typography.labelLarge.fontSize,
                                color = if (isSelected) {
                                    MaterialTheme.colorScheme.primary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                        )
                    }
                }
            }
        }
    }
}
