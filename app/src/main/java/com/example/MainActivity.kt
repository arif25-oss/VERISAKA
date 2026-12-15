package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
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
import com.example.data.signOutUser
import com.example.model.UiState
import com.example.ui.screens.AdminScreen
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.QuestionnaireScreen
import com.example.ui.screens.ResultScreen
import com.example.ui.theme.AuditKeamananTheme
import com.example.viewmodel.AuditViewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.serialization.Serializable

@Serializable
object DashboardRoute

@Serializable
object QuestionnaireRoute

@Serializable
object ResultRoute

@Serializable
object AdminRoute

/**
 * Activity utama aplikasi Audit Keamanan Informasi dengan dukungan Edge-to-Edge dan auth gating.
 */
class MainActivity : ComponentActivity() {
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

@Composable
fun AppContent() {
    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    val user = currentUser
    if (user == null) {
        AuthScreen(onAuthSuccess = { currentUser = Firebase.auth.currentUser })
    } else {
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
                            isEmailVerified = user.isEmailVerified
                        )
                    }
                }
            )
            AuthenticatedAppShell(viewModel = viewModel)
        }
    }
}

@Composable
private fun AuthenticatedAppShell(viewModel: AuditViewModel) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }
    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }

    val profileState by viewModel.profileState.collectAsStateWithLifecycle()
    val questionsState by viewModel.questionsState.collectAsStateWithLifecycle()
    val remoteQuestionsCount by viewModel.remoteQuestionsCount.collectAsStateWithLifecycle()
    val historyState by viewModel.historyState.collectAsStateWithLifecycle()
    val adminAssessmentsState by viewModel.adminAssessmentsState.collectAsStateWithLifecycle()
    val selectedAnswers by viewModel.selectedAnswers.collectAsStateWithLifecycle()
    val selectedAssessment by viewModel.selectedAssessment.collectAsStateWithLifecycle()
    val isSubmitting by viewModel.isSubmittingAssessment.collectAsStateWithLifecycle()
    val isAdminMutating by viewModel.isAdminMutating.collectAsStateWithLifecycle()
    val feedbackMessage by viewModel.feedbackMessage.collectAsStateWithLifecycle()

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

    val questionCount = (questionsState as? UiState.Success)?.data?.size ?: 20

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavRail = maxWidth >= 600.dp

        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            bottomBar = {
                if (showTopLevelChrome && !useNavRail) {
                    NavigationBar(
                        modifier = Modifier.navigationBarsPadding()
                    ) {
                        NavigationBarItem(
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
                        NavigationBarItem(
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
                                    contentDescription = "Panel Admin"
                                )
                            },
                            label = { Text("Panel Admin") }
                        )
                    }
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
                                Icon(Icons.Outlined.Dashboard, contentDescription = "Dashboard")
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
                                Icon(Icons.Outlined.AdminPanelSettings, contentDescription = "Admin")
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
                        startDestination = DashboardRoute
                    ) {
                        composable<DashboardRoute> {
                            DashboardScreen(
                                profileState = profileState,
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
                                    // Ditampilkan lewat Snackbar bila ada kendala sistem cetak
                                },
                                onBack = {
                                    navController.popBackStack(DashboardRoute, inclusive = false)
                                }
                            )
                        }

                        composable<AdminRoute> {
                            AdminScreen(
                                adminAssessmentsState = adminAssessmentsState,
                                questionsState = questionsState,
                                remoteQuestionsCount = remoteQuestionsCount,
                                isMutating = isAdminMutating,
                                onRetryAssessments = { viewModel.refreshAdminAssessments() },
                                onRetryQuestions = { viewModel.refreshQuestions() },
                                onOpenAssessment = { assessment ->
                                    viewModel.openAssessmentResult(assessment)
                                    navController.navigate(ResultRoute)
                                },
                                onDeleteAssessment = { id ->
                                    viewModel.deleteAssessment(id)
                                },
                                onSaveQuestion = { qId, domId, domNama, urutan, teks, rekom, onDone ->
                                    viewModel.saveQuestion(
                                        qId, domId, domNama, urutan, teks, rekom, onDone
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
