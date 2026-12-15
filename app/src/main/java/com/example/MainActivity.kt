package com.example

import android.os.Bundle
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Dashboard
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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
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
import com.example.ui.screens.AdminScreen
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.EmailVerificationScreen
import com.example.ui.screens.QuestionnaireScreen
import com.example.ui.screens.ResultScreen
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import com.example.ui.theme.AuditKeamananTheme
import com.example.ui.theme.LocalAuditColors
import com.example.viewmodel.AuditViewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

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

/**
 * Activity utama aplikasi Audit Keamanan Informasi dengan dukungan Edge-to-Edge dan auth gating.
 */
class MainActivity : ComponentActivity() {
    /** Mengaktifkan tampilan layar penuh edge-to-edge lalu memuat pohon UI Compose utama. */
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AuditKeamananTheme {
                AppContent()
            }
        }
    }
}

// =============================================================================
// GERBANG AUTENTIKASI & PERALIHAN SESI PENGGUNA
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
 * Komponen akar yang memantau perubahan sesi Firebase Auth secara real-time,
 * mengarahkan ke gerbang autentikasi yang tepat, serta mengisolasi ViewModel per UID pengguna.
 */
@Composable
fun AppContent() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }
    var isEmailVerified by remember { mutableStateOf(isUserEmailVerified(Firebase.auth.currentUser)) }
    var hasExplicitlySignedOut by remember { mutableStateOf(false) }
    var verificationInitialCooldown by remember { mutableIntStateOf(0) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            val user = auth.currentUser
            currentUser = user
            isEmailVerified = isUserEmailVerified(user)
            if (user == null) {
                verificationInitialCooldown = 0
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
                    onAuthSuccess = {
                        hasExplicitlySignedOut = false
                        val user = Firebase.auth.currentUser
                        currentUser = user
                        isEmailVerified = isUserEmailVerified(user)
                    },
                    onRegisteredUnverified = { verificationSent ->
                        hasExplicitlySignedOut = false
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
                        currentUser = Firebase.auth.currentUser
                        isEmailVerified = true
                    },
                    onSignOut = {
                        hasExplicitlySignedOut = true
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
                        onSignedOut = { hasExplicitlySignedOut = true }
                    )
                }
            }
        }
    }
}

// =============================================================================
// KERANGKA NAVIGASI TERAUTENTIKASI (SCAFFOLD, NAV RAIL & NAV HOST)
// =============================================================================

/**
 * Kerangka utama aplikasi setelah pengguna terverifikasi: mengelola Scaffold, Snackbar umpan balik,
 * adaptasi navigasi (CompactBottomBar di ponsel vs NavigationRail di tablet/lebar), dan NavHost.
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

    LaunchedEffect(feedbackMessage) {
        feedbackMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearFeedback()
        }
    }

    val isAdmin = (profileState as? UiState.Success)?.data?.isAdminRole == true
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentDest = navBackStackEntry?.destination
    val isTopLevel = currentDest?.hasRoute<DashboardRoute>() == true ||
        currentDest?.hasRoute<AdminRoute>() == true
    val showTopLevelChrome = isAdmin && isTopLevel

    val questionCount = ((questionsState as? UiState.Success)?.data?.size ?: 20).coerceAtMost(50)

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
                if (showTopLevelChrome && !useNavRail) {
                    CompactBottomBar(
                        isDashboardSelected = currentDest?.hasRoute<DashboardRoute>() == true,
                        isAdminSelected = currentDest?.hasRoute<AdminRoute>() == true,
                        onSelectDashboard = {
                            navController.navigate(DashboardRoute) {
                                popUpTo(DashboardRoute) { inclusive = true }
                                launchSingleTop = true
                            }
                        },
                        onSelectAdmin = {
                            navController.navigate(AdminRoute) {
                                popUpTo(DashboardRoute)
                                launchSingleTop = true
                            }
                        }
                    )
                }
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (showTopLevelChrome && useNavRail) {
                    NavigationRail {
                        NavigationRailItem(
                            selected = currentDest?.hasRoute<DashboardRoute>() == true,
                            onClick = {
                                navController.navigate(DashboardRoute) {
                                    popUpTo(DashboardRoute) { inclusive = true }
                                    launchSingleTop = true
                                }
                            },
                            icon = {
                                Icon(
                                    imageVector = if (currentDest?.hasRoute<DashboardRoute>() == true) {
                                        Icons.Filled.Dashboard
                                    } else {
                                        Icons.Outlined.Dashboard
                                    },
                                    contentDescription = "Dashboard"
                                )
                            },
                            label = { Text("Dashboard") }
                        )
                        NavigationRailItem(
                            selected = currentDest?.hasRoute<AdminRoute>() == true,
                            onClick = {
                                navController.navigate(AdminRoute) {
                                    popUpTo(DashboardRoute)
                                    launchSingleTop = true
                                }
                            },
                            icon = {
                                Icon(
                                    imageVector = if (currentDest?.hasRoute<AdminRoute>() == true) {
                                        Icons.Filled.AdminPanelSettings
                                    } else {
                                        Icons.Outlined.AdminPanelSettings
                                    },
                                    contentDescription = "Admin"
                                )
                            },
                            label = { Text("Panel Admin") }
                        )
                    }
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
                                initialOffsetX = { it / 12 },
                                animationSpec = tween(250, easing = FastOutSlowInEasing)
                            ) + fadeIn(tween(240))
                        },
                        exitTransition = {
                            slideOutHorizontally(
                                targetOffsetX = { -it / 16 },
                                animationSpec = tween(200, easing = FastOutSlowInEasing)
                            ) + fadeOut(tween(180))
                        },
                        popEnterTransition = {
                            slideInHorizontally(
                                initialOffsetX = { -it / 12 },
                                animationSpec = tween(250, easing = FastOutSlowInEasing)
                            ) + fadeIn(tween(240))
                        },
                        popExitTransition = {
                            slideOutHorizontally(
                                targetOffsetX = { it / 12 },
                                animationSpec = tween(220, easing = FastOutSlowInEasing)
                            ) + fadeOut(tween(180))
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
                                    navController.navigate(QuestionnaireRoute)
                                },
                                onOpenAssessment = { assessment ->
                                    viewModel.openAssessmentResult(assessment)
                                    navController.navigate(ResultRoute)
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
                                        navController.navigate(ResultRoute) {
                                            popUpTo(DashboardRoute)
                                        }
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<ResultRoute> {
                            ResultScreen(
                                assessment = selectedAssessment,
                                onExportFeedback = { msg ->
                                    scope.launch {
                                        snackbarHostState.showSnackbar(msg)
                                    }
                                },
                                onBack = {
                                    navController.popBackStack(DashboardRoute, inclusive = false)
                                }
                            )
                        }

                        composable<AdminRoute> {
                            AdminScreen(
                                adminAssessmentsState = adminAssessmentsState,
                                adminUsersState = adminUsersState,
                                questionsState = questionsState,
                                remoteQuestionsCount = remoteQuestionsCount,
                                missingDefaultQuestionsCount = missingDefaultQuestionsCount,
                                isMutating = isAdminMutating,
                                onRetryAssessments = { viewModel.refreshAdminAssessments() },
                                onRetryUsers = { viewModel.refreshAdminUsers() },
                                onRetryQuestions = { viewModel.refreshQuestions() },
                                onOpenAssessment = { assessment ->
                                    viewModel.openAssessmentResult(assessment)
                                    navController.navigate(ResultRoute)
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
// NAVIGASI BAWAH RINGKAS (KHUSUS PONSEL)
// =============================================================================

/**
 * Navigasi bawah ringkas & minimalis untuk ponsel tanpa padding inset ganda,
 * mempertahankan target sentuh minimal 48dp sesuai standar aksesibilitas Android.
 */
@Composable
private fun CompactBottomBar(
    isDashboardSelected: Boolean,
    isAdminSelected: Boolean,
    onSelectDashboard: () -> Unit,
    onSelectAdmin: () -> Unit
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
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CompactNavItem(
                    selected = isDashboardSelected,
                    label = "Dashboard",
                    icon = if (isDashboardSelected) Icons.Filled.Dashboard else Icons.Outlined.Dashboard,
                    testTagName = "nav_dashboard_tab",
                    onClick = onSelectDashboard,
                    modifier = Modifier.weight(1f)
                )
                CompactNavItem(
                    selected = isAdminSelected,
                    label = "Panel Admin",
                    icon = if (isAdminSelected) Icons.Filled.AdminPanelSettings else Icons.Outlined.AdminPanelSettings,
                    testTagName = "nav_admin_tab",
                    onClick = onSelectAdmin,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

/**
 * Satu tombol tab horizontal pada [CompactBottomBar] dengan target sentuh >= 48dp
 * dan sorotan warna primer saat rute sedang aktif.
 */
@Composable
private fun CompactNavItem(
    selected: Boolean,
    label: String,
    icon: ImageVector,
    testTagName: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val containerColor = if (selected) {
        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f)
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
        shape = RoundedCornerShape(12.dp),
        color = containerColor,
        modifier = modifier
            .heightIn(min = 48.dp)
            .testTag(testTagName)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = contentColor,
                modifier = Modifier.size(19.dp)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                color = contentColor,
                maxLines = 1
            )
        }
    }
}
