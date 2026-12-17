package com.example

import android.os.Bundle
import android.os.SystemClock
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.automirrored.outlined.FactCheck
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.example.data.AuditRepository
import com.example.data.isUserEmailVerified
import com.example.data.signOutUser
import com.example.model.UiState
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.screens.AdminScreen
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.EmailVerificationScreen
import com.example.ui.screens.QuestionnaireScreen
import com.example.ui.screens.ResultScreen
import com.example.ui.theme.AuditKeamananTheme
import com.example.ui.theme.LocalAuditColors
import com.example.viewmodel.AuditViewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

// =============================================================================
// KONSTANTA KEAMANAN SESI IDLE (AUTO-LOGOUT 1 MENIT)
// =============================================================================

private const val SESSION_IDLE_TIMEOUT_MS = 60_000L
private const val SESSION_IDLE_WARNING_MS = 45_000L
private const val TOUCH_THROTTLE_MS = 400L
private const val SESSION_TIMEOUT_NOTICE =
    "Sesi Anda berakhir otomatis setelah 1 menit tanpa aktivitas demi keamanan akun. Silakan masuk kembali."

// =============================================================================
// RUTE NAVIGASI TYPE-SAFE & ACTIVITY UTAMA
// =============================================================================

/** Rute layar beranda yang menampilkan ringkasan profil, tombol mulai audit, dan riwayat pribadi. */
@Serializable
object DashboardRoute

/** Rute layar pengisian kuesioner audit keamanan 5 pilar. */
@Serializable
object QuestionnaireRoute

/** Rute layar detail hasil penilaian, grafik domain, rekomendasi, dan ekspor PDF. */
@Serializable
object ResultRoute

/** Rute layar Panel Admin (khusus peran admin) untuk rekap organisasi dan bank soal. */
@Serializable
object AdminRoute

/** Enum internal tab navigasi utama yang seragam antara Android dan Web. */
private enum class PrimaryNavTab(
    val label: String,
    val contentDescription: String,
    val testTagName: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector
) {
    DASHBOARD(
        label = "Beranda",
        contentDescription = "Beranda",
        testTagName = "nav_dashboard_tab",
        selectedIcon = Icons.Filled.Dashboard,
        unselectedIcon = Icons.Outlined.Dashboard
    ),
    QUESTIONNAIRE(
        label = "Kuesioner",
        contentDescription = "Kuesioner",
        testTagName = "nav_questionnaire_tab",
        selectedIcon = Icons.AutoMirrored.Filled.FactCheck,
        unselectedIcon = Icons.AutoMirrored.Outlined.FactCheck
    ),
    RESULT(
        label = "Hasil",
        contentDescription = "Hasil Penilaian",
        testTagName = "nav_result_tab",
        selectedIcon = Icons.Filled.Assessment,
        unselectedIcon = Icons.Outlined.Assessment
    ),
    ADMIN(
        label = "Admin",
        contentDescription = "Panel Admin",
        testTagName = "nav_admin_tab",
        selectedIcon = Icons.Filled.AdminPanelSettings,
        unselectedIcon = Icons.Outlined.AdminPanelSettings
    )
}

/**
 * Activity utama aplikasi VERISAKA dengan dukungan Edge-to-Edge, auth gating,
 * dan pemantau interaksi global (sentuhan & tombol) untuk keamanan auto-logout 1 menit.
 */
class MainActivity : ComponentActivity() {
    private val _lastInteractionElapsedMs = MutableStateFlow(SystemClock.elapsedRealtime())
    private val lastInteractionElapsedMs: StateFlow<Long> = _lastInteractionElapsedMs.asStateFlow()
    @Volatile
    private var suppressTouchReset = false

    /** Mencatat waktu interaksi pengguna terbaru menggunakan jam monotonic perangkat. */
    private fun recordUserInteraction(force: Boolean = false) {
        if (!force && suppressTouchReset) return
        val now = SystemClock.elapsedRealtime()
        if (force || now - _lastInteractionElapsedMs.value >= TOUCH_THROTTLE_MS) {
            _lastInteractionElapsedMs.value = now
        }
    }

    /** Menangkap setiap interaksi sentuhan di layar untuk mereset timer sesi idle. */
    override fun dispatchTouchEvent(ev: MotionEvent?): Boolean {
        if (ev != null && (ev.actionMasked == MotionEvent.ACTION_DOWN || ev.actionMasked == MotionEvent.ACTION_MOVE)) {
            recordUserInteraction(force = ev.actionMasked == MotionEvent.ACTION_DOWN)
        }
        return super.dispatchTouchEvent(ev)
    }

    /** Menangkap setiap penekanan tombol fisik/papan ketik untuk mereset timer sesi idle. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            recordUserInteraction(force = true)
        }
        return super.dispatchKeyEvent(event)
    }

    /** Mengaktifkan tampilan layar penuh edge-to-edge lalu memuat pohon UI Compose utama. */
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AuditKeamananTheme {
                AppContent(
                    lastInteractionElapsedMs = lastInteractionElapsedMs,
                    onResetInteractionTimer = { recordUserInteraction(force = true) },
                    onWarningVisibleChanged = { visible -> suppressTouchReset = visible }
                )
            }
        }
    }
}

// =============================================================================
// GERBANG AUTENTIKASI, PENJAGA SESI IDLE & PERALIHAN SESI PENGGUNA
// =============================================================================

/**
 * Status gerbang autentikasi tingkat akar untuk memisahkan pengguna belum login,
 * belum verifikasi email, dan sudah terverifikasi sebelum membuka data Firestore.
 */
private sealed interface AuthGateState {
    /** Belum ada sesi Firebase Auth aktif; tampilkan layar Masuk/Daftar. */
    data object Unauthenticated : AuthGateState
    /** Akun email/sandi telah login namun tautan verifikasi email belum dikonfirmasi. */
    data class Unverified(val user: FirebaseUser) : AuthGateState
    /** Sesi terverifikasi penuh; siap menginisialisasi [AuditViewModel] dan layar utama. */
    data class Verified(val user: FirebaseUser) : AuthGateState
}

/**
 * Komponen akar yang memantau sesi Firebase Auth secara real-time,
 * mengawasi batas idle 1 menit untuk Pengguna maupun Admin,
 * serta mengisolasi ViewModel per UID pengguna.
 */
@Composable
fun AppContent(
    lastInteractionElapsedMs: StateFlow<Long>,
    onResetInteractionTimer: () -> Unit,
    onWarningVisibleChanged: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }
    var isEmailVerified by remember { mutableStateOf(isUserEmailVerified(Firebase.auth.currentUser)) }
    var hasExplicitlySignedOut by remember { mutableStateOf(false) }
    var sessionTimeoutNotice by remember { mutableStateOf<String?>(null) }
    var verificationInitialCooldown by remember { mutableIntStateOf(0) }
    var idleWarningSecondsLeft by remember { mutableStateOf<Int?>(null) }

    val lastInteraction by lastInteractionElapsedMs.collectAsStateWithLifecycle()

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            val user = auth.currentUser
            currentUser = user
            isEmailVerified = isUserEmailVerified(user)
            if (user == null) {
                verificationInitialCooldown = 0
                idleWarningSecondsLeft = null
            }
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    val gateState = when {
        currentUser == null -> AuthGateState.Unauthenticated
        !isEmailVerified -> AuthGateState.Unverified(requireNotNull(currentUser))
        else -> AuthGateState.Verified(requireNotNull(currentUser))
    }

    val isAuthenticated = gateState !is AuthGateState.Unauthenticated

    val performIdleLogout: (Boolean) -> Unit = { showNotice ->
        idleWarningSecondsLeft = null
        onWarningVisibleChanged(false)
        hasExplicitlySignedOut = true
        verificationInitialCooldown = 0
        if (showNotice) {
            sessionTimeoutNotice = SESSION_TIMEOUT_NOTICE
        }
        signOutUser(
            credentialManager = credentialManager,
            scope = scope
        )
    }
    val currentPerformIdleLogout by rememberUpdatedState(performIdleLogout)
    val currentIsAuthenticated by rememberUpdatedState(isAuthenticated)

    // Reset timer begitu sesi pengguna mulai aktif agar tidak terhitung dari waktu di layar Login
    LaunchedEffect(isAuthenticated, currentUser?.uid) {
        if (isAuthenticated) {
            onResetInteractionTimer()
            idleWarningSecondsLeft = null
            onWarningVisibleChanged(false)
        } else {
            idleWarningSecondsLeft = null
            onWarningVisibleChanged(false)
        }
    }

    // Beri tahu Activity saat dialog peringatan tampil agar sentuhan tidak sengaja tidak membatalinya
    LaunchedEffect(idleWarningSecondsLeft != null) {
        onWarningVisibleChanged(idleWarningSecondsLeft != null)
    }

    // Evaluasi ulang segera saat aplikasi kembali dari latar belakang atau layar terkunci
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && currentIsAuthenticated) {
                val elapsed = SystemClock.elapsedRealtime() - lastInteractionElapsedMs.value
                if (elapsed >= SESSION_IDLE_TIMEOUT_MS) {
                    currentPerformIdleLogout(true)
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Loop pengawas sesi idle 60 detik (peringatan hitung mundur mulai detik ke-45)
    LaunchedEffect(isAuthenticated, lastInteraction) {
        if (!isAuthenticated) return@LaunchedEffect
        while (true) {
            val elapsed = SystemClock.elapsedRealtime() - lastInteractionElapsedMs.value
            val remainingMs = SESSION_IDLE_TIMEOUT_MS - elapsed
            if (remainingMs <= 0L) {
                currentPerformIdleLogout(true)
                break
            } else if (elapsed >= SESSION_IDLE_WARNING_MS) {
                idleWarningSecondsLeft = ((remainingMs + 999L) / 1000L).toInt().coerceIn(1, 15)
                delay(500L)
            } else {
                idleWarningSecondsLeft = null
                val waitToWarning = (SESSION_IDLE_WARNING_MS - elapsed).coerceAtMost(1_000L)
                delay(waitToWarning.coerceAtLeast(250L))
            }
        }
    }

    // Dialog peringatan 15 detik terakhir sebelum keluar otomatis
    val warningSeconds = idleWarningSecondsLeft
    if (isAuthenticated && warningSeconds != null) {
        AlertDialog(
            onDismissRequest = {
                idleWarningSecondsLeft = null
                onWarningVisibleChanged(false)
                onResetInteractionTimer()
            },
            title = { Text("Sesi Akan Berakhir") },
            text = {
                Text(
                    text = "Tidak ada aktivitas terdeteksi. Demi keamanan akun, Anda akan keluar otomatis dalam $warningSeconds detik.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        idleWarningSecondsLeft = null
                        onWarningVisibleChanged(false)
                        onResetInteractionTimer()
                    },
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("idle_stay_signed_in_button")
                ) {
                    Text("Tetap Masuk")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { performIdleLogout(false) },
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("idle_sign_out_now_button")
                ) {
                    Text("Keluar Sekarang")
                }
            }
        )
    }

    AnimatedContent(
        targetState = gateState,
        transitionSpec = {
            (fadeIn(tween(260, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.985f, animationSpec = tween(260, easing = FastOutSlowInEasing)))
                .togetherWith(fadeOut(tween(180)))
        },
        contentKey = { state ->
            when (state) {
                AuthGateState.Unauthenticated -> "unauthenticated"
                is AuthGateState.Unverified -> "unverified:${state.user.uid}"
                is AuthGateState.Verified -> "verified:${state.user.uid}"
            }
        },
        label = "authShellTransition"
    ) { state ->
        when (state) {
            AuthGateState.Unauthenticated -> {
                AuthScreen(
                    skipAutoSignIn = hasExplicitlySignedOut,
                    sessionNotice = sessionTimeoutNotice,
                    onDismissSessionNotice = { sessionTimeoutNotice = null },
                    onAuthSuccess = {
                        hasExplicitlySignedOut = false
                        sessionTimeoutNotice = null
                        onResetInteractionTimer()
                        val user = Firebase.auth.currentUser
                        currentUser = user
                        isEmailVerified = isUserEmailVerified(user)
                    },
                    onRegisteredUnverified = { verificationSent ->
                        hasExplicitlySignedOut = false
                        sessionTimeoutNotice = null
                        onResetInteractionTimer()
                        verificationInitialCooldown = if (verificationSent) 60 else 0
                        val user = Firebase.auth.currentUser
                        currentUser = user
                        isEmailVerified = isUserEmailVerified(user)
                    }
                )
            }

            is AuthGateState.Unverified -> {
                EmailVerificationScreen(
                    userEmail = state.user.email.orEmpty(),
                    initialCooldownSeconds = verificationInitialCooldown,
                    onVerified = {
                        verificationInitialCooldown = 0
                        onResetInteractionTimer()
                        currentUser = Firebase.auth.currentUser
                        isEmailVerified = true
                    },
                    onSignOut = {
                        hasExplicitlySignedOut = true
                        sessionTimeoutNotice = null
                        verificationInitialCooldown = 0
                        signOutUser(
                            credentialManager = credentialManager,
                            scope = scope
                        )
                    }
                )
            }

            is AuthGateState.Verified -> {
                val user = state.user
                key(user.uid) {
                    val viewModel: AuditViewModel = viewModel(
                        key = user.uid,
                        factory = viewModelFactory {
                            initializer {
                                val app = checkNotNull(this[APPLICATION_KEY]) {
                                    "APPLICATION_KEY missing from CreationExtras"
                                }
                                val databaseId = app.getString(R.string.firestore_database_id)
                                val db = FirebaseFirestore.getInstance(databaseId)
                                AuditViewModel(
                                    repository = AuditRepository(db),
                                    currentUserId = user.uid,
                                    userDisplayName = user.displayName,
                                    userEmail = user.email,
                                    isEmailVerified = true
                                )
                            }
                        }
                    )
                    AuthenticatedAppShell(
                        viewModel = viewModel,
                        onSignedOut = {
                            hasExplicitlySignedOut = true
                            sessionTimeoutNotice = null
                        }
                    )
                }
            }
        }
    }
}

// =============================================================================
// KERANGKA NAVIGASI TERAUTENTIKASI (BOTTOM BAR PONSEL, RAIL TABLET & NAV HOST)
// =============================================================================

/**
 * Kerangka utama aplikasi setelah pengguna terverifikasi: mengelola Scaffold, Snackbar,
 * navigasi 3/4 menu seragam (Bottom Bar pada ponsel < 600dp, NavigationRail kiri pada tablet >= 600dp),
 * pengaman keluar kuesioner saat berpindah tab, serta pemilihan otomatis hasil terbaru pada tab Hasil.
 */
@Composable
private fun AuthenticatedAppShell(
    viewModel: AuditViewModel,
    onSignedOut: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }
    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }

    val profileState by viewModel.profileState.collectAsStateWithLifecycle()
    val profileSyncError by viewModel.profileSyncError.collectAsStateWithLifecycle()
    val questionsState by viewModel.questionsState.collectAsStateWithLifecycle()
    val remoteQuestionsCount by viewModel.remoteQuestionsCount.collectAsStateWithLifecycle()
    val missingDefaultQuestionsCount by viewModel.missingDefaultQuestionsCount.collectAsStateWithLifecycle()
    val historyState by viewModel.historyState.collectAsStateWithLifecycle()
    val adminAssessmentsState by viewModel.adminAssessmentsState.collectAsStateWithLifecycle()
    val adminUsersState by viewModel.adminUsersState.collectAsStateWithLifecycle()
    val selectedAnswers by viewModel.selectedAnswers.collectAsStateWithLifecycle()
    val selectedAssessment by viewModel.selectedAssessment.collectAsStateWithLifecycle()
    val isSubmitting by viewModel.isSubmittingAssessment.collectAsStateWithLifecycle()
    val isAdminMutating by viewModel.isAdminMutating.collectAsStateWithLifecycle()
    val feedbackMessage by viewModel.feedbackMessage.collectAsStateWithLifecycle()
    val feedbackIsError by viewModel.feedbackIsError.collectAsStateWithLifecycle()

    var pendingTabDestination by remember { mutableStateOf<PrimaryNavTab?>(null) }

    LaunchedEffect(feedbackMessage) {
        feedbackMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearFeedback()
        }
    }

    val isAdmin = (profileState as? UiState.Success)?.data?.isAdminRole == true
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentDest = navBackStackEntry?.destination
    val activeTab = when {
        currentDest?.hasRoute<QuestionnaireRoute>() == true -> PrimaryNavTab.QUESTIONNAIRE
        currentDest?.hasRoute<ResultRoute>() == true -> PrimaryNavTab.RESULT
        currentDest?.hasRoute<AdminRoute>() == true -> PrimaryNavTab.ADMIN
        else -> PrimaryNavTab.DASHBOARD
    }

    val navTabs = remember(isAdmin) {
        if (isAdmin) {
            listOf(
                PrimaryNavTab.DASHBOARD,
                PrimaryNavTab.QUESTIONNAIRE,
                PrimaryNavTab.RESULT,
                PrimaryNavTab.ADMIN
            )
        } else {
            listOf(
                PrimaryNavTab.DASHBOARD,
                PrimaryNavTab.QUESTIONNAIRE,
                PrimaryNavTab.RESULT
            )
        }
    }

    val cappedQuestions = (questionsState as? UiState.Success)?.data?.take(50).orEmpty()
    val questionCount = (cappedQuestions.size.takeIf { it > 0 } ?: 20).coerceAtMost(50)
    val answeredCount = cappedQuestions.count { selectedAnswers.containsKey(it.id) }
    val latestHistoryAssessment = (historyState as? UiState.Success)?.data?.firstOrNull()
    val effectiveResultAssessment = selectedAssessment ?: latestHistoryAssessment

    // Apabila peran Admin dicabut real-time saat sedang membuka tab Admin, arahkan kembali ke Beranda
    LaunchedEffect(isAdmin, activeTab) {
        if (!isAdmin && activeTab == PrimaryNavTab.ADMIN) {
            navController.navigate(DashboardRoute) {
                popUpTo(DashboardRoute) { inclusive = true }
                launchSingleTop = true
            }
        }
    }

    /** Menjalankan perpindahan rute secara langsung tanpa dialog konfirmasi. */
    fun navigateDirect(target: PrimaryNavTab) {
        val safeTarget = if (target == PrimaryNavTab.ADMIN && !isAdmin) PrimaryNavTab.DASHBOARD else target
        when (safeTarget) {
            PrimaryNavTab.DASHBOARD -> {
                navController.navigate(DashboardRoute) {
                    popUpTo(DashboardRoute) { inclusive = true }
                    launchSingleTop = true
                }
            }
            PrimaryNavTab.QUESTIONNAIRE -> {
                navController.navigate(QuestionnaireRoute) {
                    popUpTo(DashboardRoute)
                    launchSingleTop = true
                }
            }
            PrimaryNavTab.RESULT -> {
                if (selectedAssessment == null && latestHistoryAssessment != null) {
                    viewModel.openAssessmentResult(latestHistoryAssessment)
                }
                navController.navigate(ResultRoute) {
                    popUpTo(DashboardRoute)
                    launchSingleTop = true
                }
            }
            PrimaryNavTab.ADMIN -> {
                navController.navigate(AdminRoute) {
                    popUpTo(DashboardRoute)
                    launchSingleTop = true
                }
            }
        }
    }

    /** Menahan perpindahan tab bila pengguna sedang mengisi kuesioner agar progres tidak hilang. */
    fun requestTabNavigation(target: PrimaryNavTab) {
        if (target == activeTab) return
        if (activeTab == PrimaryNavTab.QUESTIONNAIRE && answeredCount > 0 && !isSubmitting) {
            pendingTabDestination = target
        } else {
            navigateDirect(target)
        }
    }

    val pendingDestination = pendingTabDestination
    if (pendingDestination != null) {
        ConfirmActionDialog(
            title = "Tinggalkan Kuesioner?",
            message = "Anda sudah menjawab $answeredCount dari $questionCount pertanyaan. Progres yang belum dikirim akan hilang jika berpindah halaman.",
            confirmLabel = "Ya, Keluar",
            isDestructive = true,
            onConfirm = {
                pendingTabDestination = null
                viewModel.resetQuestionnaire()
                navigateDirect(pendingDestination)
            },
            onDismiss = { pendingTabDestination = null }
        )
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavRail = maxWidth >= 600.dp

        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = {
                SnackbarHost(snackbarHostState) { data ->
                    Snackbar(
                        snackbarData = data,
                        containerColor = if (feedbackIsError) {
                            MaterialTheme.colorScheme.errorContainer
                        } else {
                            MaterialTheme.colorScheme.inverseSurface
                        },
                        contentColor = if (feedbackIsError) {
                            MaterialTheme.colorScheme.onErrorContainer
                        } else {
                            MaterialTheme.colorScheme.inverseOnSurface
                        }
                    )
                }
            },
            bottomBar = {
                if (!useNavRail) {
                    UnifiedBottomBar(
                        tabs = navTabs,
                        activeTab = activeTab,
                        onSelectTab = { requestTabNavigation(it) }
                    )
                }
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (useNavRail) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surface
                    ) {
                        Spacer(Modifier.height(8.dp))
                        navTabs.forEach { tab ->
                            val isSelected = tab == activeTab
                            NavigationRailItem(
                                selected = isSelected,
                                onClick = { requestTabNavigation(tab) },
                                icon = {
                                    Icon(
                                        imageVector = if (isSelected) tab.selectedIcon else tab.unselectedIcon,
                                        contentDescription = tab.contentDescription
                                    )
                                },
                                label = {
                                    Text(
                                        text = tab.label,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                },
                                modifier = Modifier.testTag(tab.testTagName)
                            )
                        }
                    }
                    VerticalDivider(color = LocalAuditColors.current.border)
                }

                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.TopCenter
                ) {
                    NavHost(
                        navController = navController,
                        startDestination = DashboardRoute,
                        enterTransition = {
                            slideInHorizontally(
                                initialOffsetX = { it / 16 },
                                animationSpec = tween(220, easing = FastOutSlowInEasing)
                            ) + fadeIn(tween(200))
                        },
                        exitTransition = {
                            slideOutHorizontally(
                                targetOffsetX = { -it / 20 },
                                animationSpec = tween(180, easing = FastOutSlowInEasing)
                            ) + fadeOut(tween(160))
                        },
                        popEnterTransition = {
                            slideInHorizontally(
                                initialOffsetX = { -it / 16 },
                                animationSpec = tween(220, easing = FastOutSlowInEasing)
                            ) + fadeIn(tween(200))
                        },
                        popExitTransition = {
                            slideOutHorizontally(
                                targetOffsetX = { it / 16 },
                                animationSpec = tween(180, easing = FastOutSlowInEasing)
                            ) + fadeOut(tween(160))
                        }
                    ) {
                        composable<DashboardRoute> {
                            DashboardScreen(
                                profileState = profileState,
                                profileSyncError = profileSyncError,
                                historyState = historyState,
                                questionCount = questionCount,
                                onRetryProfile = { viewModel.refreshProfile() },
                                onRetryHistory = { viewModel.refreshHistory() },
                                onStartAssessment = {
                                    viewModel.resetQuestionnaire()
                                    navigateDirect(PrimaryNavTab.QUESTIONNAIRE)
                                },
                                onOpenAssessment = { assessment ->
                                    viewModel.openAssessmentResult(assessment)
                                    navigateDirect(PrimaryNavTab.RESULT)
                                },
                                onSignOut = {
                                    onSignedOut()
                                    signOutUser(
                                        credentialManager = credentialManager,
                                        scope = scope
                                    )
                                }
                            )
                        }

                        composable<QuestionnaireRoute> {
                            QuestionnaireScreen(
                                questionsState = questionsState,
                                selectedAnswers = selectedAnswers,
                                isSubmitting = isSubmitting,
                                onRetryQuestions = { viewModel.refreshQuestions() },
                                onSelectAnswer = { qId, option ->
                                    viewModel.selectAnswer(qId, option)
                                },
                                onSubmit = { questions ->
                                    viewModel.submitAssessment(questions) {
                                        navigateDirect(PrimaryNavTab.RESULT)
                                    }
                                },
                                onBack = { requestTabNavigation(PrimaryNavTab.DASHBOARD) }
                            )
                        }

                        composable<ResultRoute> {
                            ResultScreen(
                                assessment = effectiveResultAssessment,
                                onExportFeedback = { msg ->
                                    scope.launch {
                                        snackbarHostState.showSnackbar(msg)
                                    }
                                },
                                onStartAssessment = {
                                    viewModel.resetQuestionnaire()
                                    navigateDirect(PrimaryNavTab.QUESTIONNAIRE)
                                },
                                onBack = { navigateDirect(PrimaryNavTab.DASHBOARD) }
                            )
                        }

                        composable<AdminRoute> {
                            val currentAdminName = (profileState as? UiState.Success)?.data?.nama?.ifBlank { "Administrator" }
                                ?: "Administrator"
                            AdminScreen(
                                adminName = currentAdminName,
                                adminAssessmentsState = adminAssessmentsState,
                                adminUsersState = adminUsersState,
                                questionsState = questionsState,
                                remoteQuestionsCount = remoteQuestionsCount,
                                missingDefaultQuestionsCount = missingDefaultQuestionsCount,
                                isMutating = isAdminMutating,
                                onExportFeedback = { msg ->
                                    scope.launch {
                                        snackbarHostState.showSnackbar(msg)
                                    }
                                },
                                onRetryAssessments = { viewModel.refreshAdminAssessments() },
                                onRetryUsers = { viewModel.refreshAdminUsers() },
                                onRetryQuestions = { viewModel.refreshQuestions() },
                                onOpenAssessment = { assessment ->
                                    viewModel.openAssessmentResult(assessment)
                                    navigateDirect(PrimaryNavTab.RESULT)
                                },
                                onDeleteAssessment = { id ->
                                    viewModel.deleteAssessment(id)
                                },
                                onSaveQuestion = { qId, domId, domNama, urutan, teks, rekom, options, onDone ->
                                    viewModel.saveQuestion(
                                        qId, domId, domNama, urutan, teks, rekom, options, onDone
                                    )
                                },
                                onDeleteQuestion = { id ->
                                    viewModel.deleteQuestion(id)
                                },
                                onSeedDefaults = { viewModel.seedDefaultQuestions() }
                            )
                        }
                    }
                }
            }
        }
    }
}

// =============================================================================
// NAVIGASI BAWAH SERAGAM (KHUSUS PONSEL — IDENTIK DENGAN WEB MOBILE)
// =============================================================================

/**
 * Navigasi bawah seragam 3/4 menu (Beranda, Kuesioner, Hasil, dan Admin khusus peran Admin)
 * yang tampil konsisten di seluruh layar ponsel dengan target sentuh >= 52dp dan safe area inset.
 */
@Composable
private fun UnifiedBottomBar(
    tabs: List<PrimaryNavTab>,
    activeTab: PrimaryNavTab,
    onSelectTab: (PrimaryNavTab) -> Unit
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 0.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            HorizontalDivider(color = LocalAuditColors.current.border)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                tabs.forEach { tab ->
                    val isSelected = tab == activeTab
                    UnifiedBottomNavItem(
                        selected = isSelected,
                        label = tab.label,
                        contentDescription = tab.contentDescription,
                        icon = if (isSelected) tab.selectedIcon else tab.unselectedIcon,
                        testTagName = tab.testTagName,
                        onClick = { onSelectTab(tab) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

/**
 * Satu tombol tab vertikal (ikon di atas label) pada [UnifiedBottomBar] dengan target sentuh >= 52dp
 * agar tetap rapi dan terbaca untuk 3 hingga 4 menu di berbagai ukuran ponsel.
 */
@Composable
private fun UnifiedBottomNavItem(
    selected: Boolean,
    label: String,
    contentDescription: String,
    icon: ImageVector,
    testTagName: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val containerColor = if (selected) {
        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f)
    } else {
        MaterialTheme.colorScheme.surface
    }
    val contentColor = if (selected) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.onSurfaceVariant
    }

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = containerColor,
        modifier = modifier
            .heightIn(min = 52.dp)
            .testTag(testTagName)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp, vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = contentColor,
                modifier = Modifier.size(20.dp)
            )
            Spacer(Modifier.height(3.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = contentColor,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
