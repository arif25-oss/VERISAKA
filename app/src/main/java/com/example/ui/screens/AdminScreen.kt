package com.example.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoFixHigh
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.AuditIntegrityCrypto
import com.example.data.ScoringEngine
import com.example.model.AuditQuestion
import com.example.model.MaturityLevel
import com.example.model.QuestionOption
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.example.model.UiState
import com.example.model.UserProfile
import com.example.pdf.AuditPdfExporter
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.MaturityBadge
import com.example.ui.components.QuestionEditorDialog
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

// =============================================================================
// PANEL ADMIN UTAMA (REKAP PENILAIAN, AKUN TERDAFTAR & MANAJEMEN SOAL)
// =============================================================================

/**
 * Panel Admin yang ringkas namun detail untuk memantau rekap penilaian seluruh pengguna,
 * melihat akun pengguna & admin aktif, memfilter dalam satu aksi (cari nama/email/ID + kategori),
 * serta mengelola bank pertanyaan aktif secara adaptif pada ponsel maupun tablet/desktop.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AdminScreen(
    adminName: String,
    adminAssessmentsState: UiState<List<SecurityAssessment>>,
    adminUsersState: UiState<List<UserProfile>>,
    questionsState: UiState<List<AuditQuestion>>,
    remoteQuestionsCount: Int,
    missingDefaultQuestionsCount: Int,
    isMutating: Boolean,
    onExportFeedback: (String) -> Unit,
    onRetryAssessments: () -> Unit,
    onRetryUsers: () -> Unit,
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
    val context = LocalContext.current
    var selectedTab by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf("") }
    var maturityFilter by remember { mutableStateOf("Semua") }
    var roleFilter by remember { mutableStateOf("Semua") }
    var selectedUserId by remember { mutableStateOf<String?>(null) }
    var usersExpanded by remember { mutableStateOf(true) }
    var domainFilter by remember { mutableIntStateOf(0) }

    var editingQuestion by remember { mutableStateOf<AuditQuestion?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }
    var questionToDelete by remember { mutableStateOf<AuditQuestion?>(null) }
    var assessmentToDelete by remember { mutableStateOf<SecurityAssessment?>(null) }
    var showExportScopeDialog by remember { mutableStateOf(false) }

    val suggestedNextUrutan = remember(questionsState) {
        val currentList = (questionsState as? UiState.Success)?.data.orEmpty()
        ((currentList.maxOfOrNull { it.urutan.toInt() } ?: 0) + 1).coerceIn(1, 50)
    }

    val allUsers = remember(adminUsersState) {
        (adminUsersState as? UiState.Success)?.data.orEmpty()
    }
    val usersById = remember(allUsers) {
        allUsers.associateBy { it.userId.ifBlank { it.id } }
    }
    val allAssessments = remember(adminAssessmentsState) {
        (adminAssessmentsState as? UiState.Success)?.data.orEmpty()
    }
    val assessmentCountByUserId = remember(allAssessments) {
        allAssessments.groupingBy { it.userId }.eachCount()
    }

    val normalizedQuery = remember(searchQuery) { searchQuery.trim().lowercase() }

    val filteredUsers = remember(allUsers, normalizedQuery, roleFilter) {
        allUsers.filter { user ->
            val uid = user.userId.ifBlank { user.id }
            val matchesRole = when (roleFilter) {
                "Admin" -> user.isAdminRole
                "Pengguna" -> !user.isAdminRole
                else -> true
            }
            val matchesSearch = normalizedQuery.isEmpty() ||
                user.nama.lowercase().contains(normalizedQuery) ||
                user.email.lowercase().contains(normalizedQuery) ||
                uid.lowercase().contains(normalizedQuery)
            matchesRole && matchesSearch
        }
    }

    val filteredAssessments = remember(
        allAssessments,
        usersById,
        normalizedQuery,
        maturityFilter,
        roleFilter,
        selectedUserId
    ) {
        allAssessments.filter { item ->
            val userProfile = usersById[item.userId]
            val matchesSelectedUser = selectedUserId == null || item.userId == selectedUserId
            val matchesTier = maturityFilter == "Semua" ||
                item.tingkat.equals(maturityFilter, ignoreCase = true)
            val matchesRole = when (roleFilter) {
                "Admin" -> userProfile?.isAdminRole == true
                "Pengguna" -> userProfile?.isAdminRole != true
                else -> true
            }
            val shortCode = if (item.integrityHash.isNotBlank()) {
                AuditIntegrityCrypto.formatShortCode(item.integrityHash).lowercase()
            } else {
                ""
            }
            val matchesSearch = normalizedQuery.isEmpty() ||
                item.userNama.lowercase().contains(normalizedQuery) ||
                item.userId.lowercase().contains(normalizedQuery) ||
                item.id.lowercase().contains(normalizedQuery) ||
                shortCode.contains(normalizedQuery) ||
                (userProfile?.email?.lowercase()?.contains(normalizedQuery) == true)
            matchesSelectedUser && matchesTier && matchesRole && matchesSearch
        }
    }

    val selectedUserProfile = remember(selectedUserId, usersById) {
        selectedUserId?.let { usersById[it] }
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

    val hasActiveRecapFilter = normalizedQuery.isNotEmpty() ||
        maturityFilter != "Semua" ||
        roleFilter != "Semua" ||
        selectedUserId != null

    fun triggerAdminPdfExport(useFiltered: Boolean) {
        val targetAssessments = if (useFiltered) filteredAssessments else allAssessments
        val targetUsers = if (useFiltered) {
            if (selectedUserId != null) {
                allUsers.filter { (it.userId.ifBlank { it.id }) == selectedUserId }
            } else {
                filteredUsers
            }
        } else {
            allUsers
        }
        val scopeDesc = if (useFiltered) {
            "Data Terfilter (${targetAssessments.size} dari ${allAssessments.size} laporan)"
        } else {
            "Semua User Terdaftar (${targetAssessments.size} laporan)"
        }
        val launched = AuditPdfExporter.printOrSaveAdminRecapPdf(
            context = context,
            adminName = adminName,
            scopeLabel = scopeDesc,
            assessments = targetAssessments,
            users = targetUsers
        )
        if (!launched) {
            onExportFeedback("Layanan cetak PDF tidak tersedia pada perangkat ini.")
        }
    }

    if (showExportScopeDialog) {
        AlertDialog(
            onDismissRequest = { showExportScopeDialog = false },
            title = { Text("Pilih Cakupan Ekspor PDF") },
            text = {
                Text(
                    "Filter rekap sedang aktif. Pilih apakah Anda ingin mengekspor hanya hasil yang sedang terfilter (${filteredAssessments.size} laporan) atau seluruh hasil audit dari semua user terdaftar (${allAssessments.size} laporan)."
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showExportScopeDialog = false
                        triggerAdminPdfExport(useFiltered = false)
                    },
                    modifier = Modifier.testTag("admin_export_all_confirm")
                ) {
                    Text("Semua (${allAssessments.size})")
                }
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { showExportScopeDialog = false }) {
                        Text("Batal")
                    }
                    OutlinedButton(
                        onClick = {
                            showExportScopeDialog = false
                            triggerAdminPdfExport(useFiltered = true)
                        },
                        enabled = filteredAssessments.isNotEmpty() || filteredUsers.isNotEmpty(),
                        modifier = Modifier.testTag("admin_export_filtered_confirm")
                    ) {
                        Text("Terfilter (${filteredAssessments.size})")
                    }
                }
            }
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

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        val isWide = maxWidth >= 840.dp
        val contentPadding = if (isWide) 20.dp else 14.dp

        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 1140.dp)
        ) {
            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Rekap Penilaian") },
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("admin_tab_recap")
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = { Text("Manajemen Soal") },
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("admin_tab_questions")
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
                    if (isWide) {
                        // Tata letak 2 kolom adaptif untuk Tablet / Laptop / Desktop
                        Row(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(horizontal = contentPadding, vertical = 14.dp),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            LazyColumn(
                                modifier = Modifier
                                    .weight(0.42f)
                                    .fillMaxSize(),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                item(key = "wide_stats") {
                                    AdminRecapStatsCard(
                                        assessments = allAssessments,
                                        totalUsersCount = allUsers.size
                                    )
                                }
                                item(key = "wide_users") {
                                    RegisteredUsersCard(
                                        usersState = adminUsersState,
                                        filteredUsers = filteredUsers,
                                        totalUsers = allUsers,
                                        assessmentCountByUserId = assessmentCountByUserId,
                                        selectedUserId = selectedUserId,
                                        expanded = true,
                                        collapsible = false,
                                        onToggleExpand = {},
                                        onSelectUser = { uid ->
                                            selectedUserId = if (selectedUserId == uid) null else uid
                                        },
                                        onRetry = onRetryUsers
                                    )
                                }
                            }

                            LazyColumn(
                                modifier = Modifier
                                    .weight(0.58f)
                                    .fillMaxSize(),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                item(key = "wide_unified_search") {
                                    UnifiedAdminSearchFilterBar(
                                        searchQuery = searchQuery,
                                        onSearchQueryChange = { searchQuery = it },
                                        maturityFilter = maturityFilter,
                                        onMaturityFilterChange = { maturityFilter = it },
                                        roleFilter = roleFilter,
                                        onRoleFilterChange = { roleFilter = it },
                                        selectedUser = selectedUserProfile,
                                        onClearSelectedUser = { selectedUserId = null },
                                        onResetAll = {
                                            searchQuery = ""
                                            maturityFilter = "Semua"
                                            roleFilter = "Semua"
                                            selectedUserId = null
                                        }
                                    )
                                }

                                item(key = "wide_recap_header") {
                                    RecapCountHeader(
                                        shownCount = filteredAssessments.size,
                                        totalCount = allAssessments.size
                                    )
                                }

                                item(key = "wide_export_pdf_cta") {
                                    Button(
                                        onClick = {
                                            if (hasActiveRecapFilter) {
                                                showExportScopeDialog = true
                                            } else {
                                                triggerAdminPdfExport(useFiltered = false)
                                            }
                                        },
                                        enabled = allAssessments.isNotEmpty() || allUsers.isNotEmpty(),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(min = 48.dp)
                                            .testTag("admin_export_pdf_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.PictureAsPdf,
                                            contentDescription = null,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            if (hasActiveRecapFilter) {
                                                "Ekspor PDF Rekap (${filteredAssessments.size} Terfilter / Semua)"
                                            } else {
                                                "Ekspor PDF Semua Hasil Audit (${allAssessments.size})"
                                            }
                                        )
                                    }
                                }

                                adminRecapItems(
                                    adminAssessmentsState = adminAssessmentsState,
                                    filteredAssessments = filteredAssessments,
                                    usersById = usersById,
                                    onRetryAssessments = onRetryAssessments,
                                    onOpenAssessment = onOpenAssessment,
                                    onRequestDelete = { assessmentToDelete = it }
                                )
                            }
                        }
                    } else {
                        // Tata letak 1 kolom ringkas & ergonomis untuk Ponsel
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = contentPadding, vertical = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            item(key = "admin_recap_stats") {
                                AdminRecapStatsCard(
                                    assessments = allAssessments,
                                    totalUsersCount = allUsers.size
                                )
                            }

                            item(key = "unified_search_filter") {
                                UnifiedAdminSearchFilterBar(
                                    searchQuery = searchQuery,
                                    onSearchQueryChange = { searchQuery = it },
                                    maturityFilter = maturityFilter,
                                    onMaturityFilterChange = { maturityFilter = it },
                                    roleFilter = roleFilter,
                                    onRoleFilterChange = { roleFilter = it },
                                    selectedUser = selectedUserProfile,
                                    onClearSelectedUser = { selectedUserId = null },
                                    onResetAll = {
                                        searchQuery = ""
                                        maturityFilter = "Semua"
                                        roleFilter = "Semua"
                                        selectedUserId = null
                                    }
                                )
                            }

                            item(key = "registered_users_section") {
                                RegisteredUsersCard(
                                    usersState = adminUsersState,
                                    filteredUsers = filteredUsers,
                                    totalUsers = allUsers,
                                    assessmentCountByUserId = assessmentCountByUserId,
                                    selectedUserId = selectedUserId,
                                    expanded = usersExpanded,
                                    collapsible = true,
                                    onToggleExpand = { usersExpanded = !usersExpanded },
                                    onSelectUser = { uid ->
                                        selectedUserId = if (selectedUserId == uid) null else uid
                                    },
                                    onRetry = onRetryUsers
                                )
                            }

                            item(key = "recap_count_header") {
                                RecapCountHeader(
                                    shownCount = filteredAssessments.size,
                                    totalCount = allAssessments.size
                                )
                            }

                            item(key = "compact_export_pdf_cta") {
                                Button(
                                    onClick = {
                                        if (hasActiveRecapFilter) {
                                            showExportScopeDialog = true
                                        } else {
                                            triggerAdminPdfExport(useFiltered = false)
                                        }
                                    },
                                    enabled = allAssessments.isNotEmpty() || allUsers.isNotEmpty(),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(min = 48.dp)
                                        .testTag("admin_export_pdf_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.PictureAsPdf,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        if (hasActiveRecapFilter) {
                                            "Ekspor PDF Rekap (${filteredAssessments.size} Terfilter / Semua)"
                                        } else {
                                            "Ekspor PDF Semua Hasil Audit (${allAssessments.size})"
                                        }
                                    )
                                }
                            }

                            adminRecapItems(
                                adminAssessmentsState = adminAssessmentsState,
                                filteredAssessments = filteredAssessments,
                                usersById = usersById,
                                onRetryAssessments = onRetryAssessments,
                                onOpenAssessment = onOpenAssessment,
                                onRequestDelete = { assessmentToDelete = it }
                            )
                        }
                    }
                } else {
                    // Tab Manajemen Soal
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = contentPadding, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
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
                                EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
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
                                        EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "No. ${q.urutan} • ${q.domainNama}",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.weight(1f)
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
                                                            contentDescription = "Edit pertanyaan",
                                                            modifier = Modifier.size(20.dp)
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
                                                                tint = MaterialTheme.colorScheme.error,
                                                                modifier = Modifier.size(20.dp)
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
}

// =============================================================================
// DAFTAR ITEM REKAP, PENCARIAN TERPADU & DAFTAR AKUN TERDAFTAR
// =============================================================================

/**
 * Ekstensi [LazyListScope] untuk merender state loading, error, kosong, atau daftar kartu
 * rekap penilaian secara seragam baik di tata letak 1 kolom ponsel maupun 2 kolom tablet/desktop.
 */
private fun androidx.compose.foundation.lazy.LazyListScope.adminRecapItems(
    adminAssessmentsState: UiState<List<SecurityAssessment>>,
    filteredAssessments: List<SecurityAssessment>,
    usersById: Map<String, UserProfile>,
    onRetryAssessments: () -> Unit,
    onOpenAssessment: (SecurityAssessment) -> Unit,
    onRequestDelete: (SecurityAssessment) -> Unit
) {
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
            if (filteredAssessments.isEmpty()) {
                item {
                    EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
                        Text(
                            text = "Tidak Ada Data Penilaian",
                            style = MaterialTheme.typography.titleSmall
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Belum ada hasil penilaian yang cocok dengan kata kunci atau filter yang dipilih.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            } else {
                items(filteredAssessments, key = { it.id }) { ass ->
                    Box(modifier = Modifier.animateItem()) {
                        AdminRecapDetailCard(
                            assessment = ass,
                            userProfile = usersById[ass.userId],
                            onClick = { onOpenAssessment(ass) },
                            onDelete = { onRequestDelete(ass) }
                        )
                    }
                }
            }
        }
    }
}

/**
 * Baris judul kecil di atas daftar rekap yang menunjukkan jumlah laporan tampil dibanding total keseluruhan.
 */
@Composable
private fun RecapCountHeader(shownCount: Int, totalCount: Int) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 2.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = "Hasil Penilaian",
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onBackground
        )
        Text(
            text = if (shownCount == totalCount) "$totalCount laporan" else "$shownCount dari $totalCount laporan",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

/**
 * Bar pencarian dan filter kategori terpadu dalam satu baris aksi:
 * Admin dapat mencari nama, email, atau ID sekaligus menyaring Tingkat & Peran dari satu kontrol.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun UnifiedAdminSearchFilterBar(
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    maturityFilter: String,
    onMaturityFilterChange: (String) -> Unit,
    roleFilter: String,
    onRoleFilterChange: (String) -> Unit,
    selectedUser: UserProfile?,
    onClearSelectedUser: () -> Unit,
    onResetAll: () -> Unit
) {
    var filterMenuExpanded by remember { mutableStateOf(false) }
    val auditColors = LocalAuditColors.current
    val activeFilterCount = (if (maturityFilter != "Semua") 1 else 0) +
        (if (roleFilter != "Semua") 1 else 0)
    val hasAnyActiveFilter = activeFilterCount > 0 || selectedUser != null

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchQueryChange,
                placeholder = {
                    Text(
                        text = "Cari nama, email, atau ID...",
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                },
                leadingIcon = {
                    Icon(
                        imageVector = Icons.Outlined.Search,
                        contentDescription = null,
                        modifier = Modifier.size(20.dp)
                    )
                },
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(
                            onClick = { onSearchQueryChange("") },
                            modifier = Modifier.size(48.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Bersihkan pencarian",
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                },
                singleLine = true,
                modifier = Modifier
                    .weight(1f)
                    .testTag("admin_search_input")
            )

            Box {
                val filterActive = activeFilterCount > 0
                Surface(
                    onClick = { filterMenuExpanded = true },
                    shape = RoundedCornerShape(12.dp),
                    color = if (filterActive) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        MaterialTheme.colorScheme.surface
                    },
                    border = BorderStroke(
                        1.dp,
                        if (filterActive) MaterialTheme.colorScheme.primary else auditColors.border
                    ),
                    modifier = Modifier
                        .heightIn(min = 52.dp)
                        .testTag("admin_filter_button")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Tune,
                            contentDescription = "Filter kategori & peran",
                            tint = if (filterActive) {
                                MaterialTheme.colorScheme.onPrimaryContainer
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            modifier = Modifier.size(20.dp)
                        )
                        if (filterActive) {
                            Text(
                                text = activeFilterCount.toString(),
                                style = TabularScoreStyle.copy(
                                    fontSize = MaterialTheme.typography.labelMedium.fontSize,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            )
                        }
                    }
                }

                DropdownMenu(
                    expanded = filterMenuExpanded,
                    onDismissRequest = { filterMenuExpanded = false }
                ) {
                    Text(
                        text = "TINGKAT KEMATANGAN",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
                    )
                    listOf("Semua", "Tinggi", "Sedang", "Rendah").forEach { tier ->
                        DropdownMenuItem(
                            text = { Text(tier) },
                            trailingIcon = if (maturityFilter == tier) {
                                {
                                    Icon(
                                        imageVector = Icons.Outlined.Check,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            } else null,
                            onClick = {
                                onMaturityFilterChange(tier)
                                filterMenuExpanded = false
                            }
                        )
                    }

                    HorizontalDivider(color = auditColors.border)

                    Text(
                        text = "PERAN AKUN",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
                    )
                    listOf("Semua", "Admin", "Pengguna").forEach { roleOpt ->
                        DropdownMenuItem(
                            text = { Text(roleOpt) },
                            trailingIcon = if (roleFilter == roleOpt) {
                                {
                                    Icon(
                                        imageVector = Icons.Outlined.Check,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            } else null,
                            onClick = {
                                onRoleFilterChange(roleOpt)
                                filterMenuExpanded = false
                            }
                        )
                    }

                    if (hasAnyActiveFilter) {
                        HorizontalDivider(color = auditColors.border)
                        DropdownMenuItem(
                            text = {
                                Text(
                                    text = "Reset Semua Filter",
                                    color = MaterialTheme.colorScheme.error,
                                    fontWeight = FontWeight.Medium
                                )
                            },
                            onClick = {
                                onResetAll()
                                filterMenuExpanded = false
                            }
                        )
                    }
                }
            }
        }

        AnimatedVisibility(visible = hasAnyActiveFilter) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (maturityFilter != "Semua") {
                    InputChip(
                        selected = true,
                        onClick = { onMaturityFilterChange("Semua") },
                        label = { Text("Tingkat: $maturityFilter") },
                        trailingIcon = {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Hapus filter tingkat",
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    )
                }
                if (roleFilter != "Semua") {
                    InputChip(
                        selected = true,
                        onClick = { onRoleFilterChange("Semua") },
                        label = { Text("Peran: $roleFilter") },
                        trailingIcon = {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Hapus filter peran",
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    )
                }
                if (selectedUser != null) {
                    InputChip(
                        selected = true,
                        onClick = onClearSelectedUser,
                        label = {
                            Text(
                                text = "Akun: ${selectedUser.nama}",
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        },
                        trailingIcon = {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Hapus filter akun terpilih",
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    )
                }
                TextButton(
                    onClick = onResetAll,
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Text("Reset")
                }
            }
        }
    }
}

/**
 * Daftar akun pengguna dan admin yang terdaftar/aktif.
 * Ketuk salah satu akun untuk memfilter rekap penilaian secara langsung ke akun tersebut.
 */
@Composable
private fun RegisteredUsersCard(
    usersState: UiState<List<UserProfile>>,
    filteredUsers: List<UserProfile>,
    totalUsers: List<UserProfile>,
    assessmentCountByUserId: Map<String, Int>,
    selectedUserId: String?,
    expanded: Boolean,
    collapsible: Boolean,
    onToggleExpand: () -> Unit,
    onSelectUser: (String) -> Unit,
    onRetry: () -> Unit
) {
    val auditColors = LocalAuditColors.current
    val adminCount = remember(totalUsers) { totalUsers.count { it.isAdminRole } }
    val memberCount = totalUsers.size - adminCount

    EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Group,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
                Column {
                    Text(
                        text = "Akun Terdaftar & Aktif",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "${totalUsers.size} akun · $adminCount Admin · $memberCount Pengguna",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            if (collapsible) {
                IconButton(
                    onClick = onToggleExpand,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("toggle_registered_users_button")
                ) {
                    Icon(
                        imageVector = if (expanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                        contentDescription = if (expanded) "Sembunyikan daftar akun" else "Tampilkan daftar akun"
                    )
                }
            }
        }

        AnimatedVisibility(visible = expanded) {
            Column(
                modifier = Modifier.padding(top = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                when (usersState) {
                    is UiState.Loading -> {
                        Text(
                            text = "Memuat daftar akun terdaftar...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    is UiState.Error -> {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = usersState.message,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                            TextButton(
                                onClick = onRetry,
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Text("Muat Ulang Daftar Akun")
                            }
                        }
                    }
                    is UiState.Success -> {
                        if (filteredUsers.isEmpty()) {
                            Text(
                                text = "Tidak ada akun yang cocok dengan filter atau pencarian saat ini.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            Text(
                                text = "Ketuk akun untuk menyaring rekap penilaiannya.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            filteredUsers.forEach { user ->
                                val uid = user.userId.ifBlank { user.id }
                                val isSelected = selectedUserId == uid
                                val auditCount = assessmentCountByUserId[uid] ?: 0
                                val shortId = "#${uid.take(6).uppercase()}"
                                val initials = user.nama
                                    .trim()
                                    .split(" ")
                                    .filter { it.isNotBlank() }
                                    .take(2)
                                    .joinToString("") { it.first().uppercase() }
                                    .ifBlank { "U" }

                                Surface(
                                    onClick = { onSelectUser(uid) },
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (isSelected) {
                                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                                    } else {
                                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.28f)
                                    },
                                    border = BorderStroke(
                                        1.dp,
                                        if (isSelected) MaterialTheme.colorScheme.primary else auditColors.border
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(min = 56.dp)
                                        .testTag("admin_user_row_$uid")
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(34.dp)
                                                .clip(CircleShape)
                                                .background(
                                                    if (user.isAdminRole) {
                                                        MaterialTheme.colorScheme.primaryContainer
                                                    } else {
                                                        MaterialTheme.colorScheme.surfaceVariant
                                                    }
                                                ),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = initials,
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = if (user.isAdminRole) {
                                                    MaterialTheme.colorScheme.onPrimaryContainer
                                                } else {
                                                    MaterialTheme.colorScheme.onSurfaceVariant
                                                }
                                            )
                                        }

                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Text(
                                                    text = user.nama,
                                                    style = MaterialTheme.typography.bodyMedium,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                    modifier = Modifier.weight(1f, fill = false)
                                                )
                                                RoleChip(isAdmin = user.isAdminRole)
                                            }
                                            Text(
                                                text = "${user.email} · $shortId",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }

                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.surface
                                        ) {
                                            Text(
                                                text = "$auditCount audit",
                                                style = TabularScoreStyle.copy(
                                                    fontSize = MaterialTheme.typography.labelSmall.fontSize,
                                                    color = MaterialTheme.colorScheme.primary
                                                ),
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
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
}

/**
 * Kartu rekap penilaian yang ringkas namun detail:
 * menampilkan nama penuh, badge peran, tanggal, ID/email ringkas, status segel SHA-256, skor, dan aksi cepat.
 */
@Composable
private fun AdminRecapDetailCard(
    assessment: SecurityAssessment,
    userProfile: UserProfile?,
    onClick: () -> Unit,
    onDelete: () -> Unit
) {
    val level = MaturityLevel.fromString(assessment.tingkat)
    val auditColors = LocalAuditColors.current
    val shortUid = "#${assessment.userId.take(6).uppercase()}"
    val hasIntegritySeal = assessment.integrityHash.isNotBlank()
    val metaLine = buildString {
        append(ScoringEngine.formatTimestamp(assessment.createdAt))
        append(" · ")
        append(shortUid)
        if (!userProfile?.email.isNullOrBlank()) {
            append(" · ")
            append(userProfile?.email)
        }
    }

    EnterpriseCard(
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        modifier = Modifier.testTag("admin_recap_item_${assessment.id}")
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Text(
                    text = assessment.userNama,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (userProfile != null) {
                    RoleChip(isAdmin = userProfile.isAdminRole)
                }
            }
            if (hasIntegritySeal) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.VerifiedUser,
                        contentDescription = "Tersegel SHA-256",
                        tint = auditColors.tinggiText,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = "SHA-256",
                        style = MaterialTheme.typography.labelSmall,
                        color = auditColors.tinggiText
                    )
                }
            }
        }

        Spacer(Modifier.height(2.dp))

        Text(
            text = metaLine,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )

        Spacer(Modifier.height(8.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Skor ${ScoringEngine.formatScore(assessment.skorTotal)}",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.bodyMedium.fontSize,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                )
                MaturityBadge(level = level)
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("delete_assessment_${assessment.id}")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.DeleteOutline,
                        contentDescription = "Hapus hasil penilaian",
                        tint = MaterialTheme.colorScheme.error,
                        modifier = Modifier.size(20.dp)
                    )
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                    contentDescription = "Lihat detail laporan",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

// =============================================================================
// RINGKASAN STATISTIK ORGANISASI & PIL DISTRIBUSI TINGKAT
// =============================================================================

/**
 * Kartu KPI ringkas organisasi yang menampilkan total penilaian, rata-rata skor,
 * jumlah akun terdaftar/aktif, dan distribusi tingkat kematangan Tinggi/Sedang/Rendah.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AdminRecapStatsCard(
    assessments: List<SecurityAssessment>,
    totalUsersCount: Int
) {
    val auditColors = LocalAuditColors.current
    val total = assessments.size
    val avgScore = remember(assessments) {
        if (assessments.isEmpty()) 0.0 else assessments.map { it.skorTotal }.average()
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
    val avgColor = if (assessments.isEmpty()) {
        MaterialTheme.colorScheme.onSurfaceVariant
    } else {
        when (MaturityLevel.fromScore(avgScore)) {
            MaturityLevel.TINGGI -> auditColors.tinggiText
            MaturityLevel.SEDANG -> auditColors.sedangText
            MaturityLevel.RENDAH -> auditColors.rendahText
        }
    }

    EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
        Text(
            text = "RINGKASAN ORGANISASI",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Penilaian",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = total.toString(),
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.titleLarge.fontSize,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Rata-rata",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = if (assessments.isEmpty()) "–" else "${ScoringEngine.formatScore(avgScore)}%",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.titleLarge.fontSize,
                        color = avgColor
                    )
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Akun Aktif",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = totalUsersCount.toString(),
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.titleLarge.fontSize,
                        color = MaterialTheme.colorScheme.primary
                    )
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = auditColors.border)
        Spacer(Modifier.height(8.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            AdminTierPill("$tinggiCount Tinggi", auditColors.tinggiContainer, auditColors.tinggiText)
            AdminTierPill("$sedangCount Sedang", auditColors.sedangContainer, auditColors.sedangText)
            AdminTierPill("$rendahCount Rendah", auditColors.rendahContainer, auditColors.rendahText)
        }
    }
}

/**
 * Pil ringkas jumlah laporan per kategori tingkat kematangan pada kartu statistik admin.
 */
@Composable
private fun AdminTierPill(
    label: String,
    containerColor: Color,
    contentColor: Color
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
        )
    }
}
