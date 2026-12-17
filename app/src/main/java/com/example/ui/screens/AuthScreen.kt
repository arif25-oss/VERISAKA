/**
 * Halaman autentikasi aplikasi VERISAKA (Masuk & Daftar Email serta Google Sign-In).
 * Menggunakan tata letak adaptif bebas kartu bertumpuk (1 kolom di HP, 2 kolom di Tablet/Layar Lebar),
 * contoh pengisian jelas (@gmail.com), validasi per-kolom, dan checklist syarat kata sandi real-time.
 */
package com.example.ui.screens

import android.util.Patterns
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import com.example.data.PasswordPolicyCheck
import com.example.data.attemptAutoSignIn
import com.example.data.evaluatePasswordPolicy
import com.example.data.isValidFullName
import com.example.data.onGoogleSignInClicked
import com.example.data.registerWithEmail
import com.example.data.sendPasswordReset
import com.example.data.signInWithEmail
import com.example.ui.components.AuthHeroHeader
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.InlineErrorBanner
import com.example.ui.theme.LocalAuditColors
import kotlinx.coroutines.delay

// =============================================================================
// STATE AKSI & LAYAR UTAMA AUTENTIKASI (MASUK / DAFTAR / RESET SANDI)
// =============================================================================

/**
 * Penanda operasi autentikasi yang sedang berlangsung agar tombol lain terkunci dan mencegah klik ganda.
 */
private enum class AuthBusyAction {
    NONE, EMAIL_SUBMIT, GOOGLE
}

/**
 * Menampilkan antarmuka autentikasi lengkap (Masuk/Daftar Email dan Google Sign-In)
 * dengan header terbuka tanpa kartu bertumpuk dan penyesuaian lebar perangkat.
 *
 * @param skipAutoSignIn Lewati auto-login Credential Manager setelah pengguna keluar manual.
 * @param onAuthSuccess Callback yang dipanggil saat sesi pengguna berhasil terautentikasi.
 * @param onRegisteredUnverified Callback saat akun baru berhasil didaftarkan dan menunggu verifikasi email.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthScreen(
    skipAutoSignIn: Boolean = false,
    sessionNotice: String? = null,
    onDismissSessionNotice: () -> Unit = {},
    onAuthSuccess: () -> Unit,
    onRegisteredUnverified: (verificationEmailSent: Boolean) -> Unit = {}
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var selectedTab by remember { mutableIntStateOf(0) } // 0 = Masuk, 1 = Daftar
    var nama by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    var busyAction by remember { mutableStateOf(AuthBusyAction.NONE) }
    var serverError by remember { mutableStateOf<String?>(null) }
    var namaError by remember { mutableStateOf<String?>(null) }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var confirmPasswordError by remember { mutableStateOf<String?>(null) }

    var showResetDialog by remember { mutableStateOf(false) }
    var resetEmail by remember { mutableStateOf("") }
    var resetCooldownSeconds by remember { mutableIntStateOf(0) }
    var isSendingReset by remember { mutableStateOf(false) }
    var resetError by remember { mutableStateOf<String?>(null) }
    var resetSuccessMessage by remember { mutableStateOf<String?>(null) }

    val passwordPolicy = remember(password) { evaluatePasswordPolicy(password) }

    LaunchedEffect(resetCooldownSeconds) {
        if (resetCooldownSeconds > 0) {
            delay(1000L)
            resetCooldownSeconds -= 1
        }
    }

    LaunchedEffect(skipAutoSignIn) {
        if (!skipAutoSignIn) {
            attemptAutoSignIn(
                context = context,
                credentialManager = credentialManager,
                onAuthSuccess = {
                    if (busyAction == AuthBusyAction.NONE) {
                        onAuthSuccess()
                    }
                },
                onUnauthenticated = {},
                scope = scope
            )
        }
    }

    val isBusy = busyAction != AuthBusyAction.NONE

    /** Menghapus seluruh pesan error inline dan server saat pengguna berpindah tab atau mengirim ulang. */
    fun clearAllErrors() {
        serverError = null
        namaError = null
        emailError = null
        passwordError = null
        confirmPasswordError = null
        if (sessionNotice != null) onDismissSessionNotice()
    }

    /**
     * Memvalidasi kolom nama, email, kata sandi (dan konfirmasi pada mode Daftar) secara lokal,
     * lalu memanggil autentikasi email/pendaftaran ke Firebase Auth jika seluruh input valid.
     */
    fun submitEmailForm() {
        val cleanEmail = email.trim()
        val cleanNama = nama.trim()
        clearAllErrors()

        var hasValidationError = false

        if (selectedTab == 1 && !isValidFullName(cleanNama)) {
            namaError = "Masukkan nama lengkap yang valid (minimal 2 huruf, contoh: Budi Santoso)."
            hasValidationError = true
        }
        if (!Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            emailError = "Format email belum valid. Contoh: budi.santoso@gmail.com."
            hasValidationError = true
        }
        if (selectedTab == 1) {
            val missingSummary = passwordPolicy.missingSummary()
            if (missingSummary != null) {
                passwordError = missingSummary
                hasValidationError = true
            }
            if (confirmPassword.isEmpty() || password != confirmPassword) {
                confirmPasswordError = "Konfirmasi kata sandi harus sama dengan kata sandi di atas."
                hasValidationError = true
            }
        } else if (password.length < 6) {
            passwordError = "Masukkan kata sandi akun Anda (minimal 6 karakter)."
            hasValidationError = true
        }

        if (hasValidationError) return

        busyAction = AuthBusyAction.EMAIL_SUBMIT
        if (selectedTab == 0) {
            signInWithEmail(
                email = cleanEmail,
                password = password,
                scope = scope,
                onAuthSuccess = {
                    busyAction = AuthBusyAction.NONE
                    onAuthSuccess()
                },
                onAuthError = { msg ->
                    busyAction = AuthBusyAction.NONE
                    serverError = msg
                }
            )
        } else {
            registerWithEmail(
                nama = cleanNama,
                email = cleanEmail,
                password = password,
                scope = scope,
                onAuthSuccess = { verificationSent ->
                    busyAction = AuthBusyAction.NONE
                    onRegisteredUnverified(verificationSent)
                },
                onAuthError = { msg ->
                    busyAction = AuthBusyAction.NONE
                    serverError = msg
                }
            )
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing
    ) { innerPadding ->
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            val isWideLayout = maxWidth >= 720.dp
            val horizontalPad = if (isWideLayout) 32.dp else 18.dp

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = horizontalPad, vertical = 18.dp),
                contentAlignment = Alignment.Center
            ) {
                if (isWideLayout) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 960.dp),
                        horizontalArrangement = Arrangement.spacedBy(32.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        AuthHeroHeader(
                            showHighlights = true,
                            modifier = Modifier.weight(0.92f)
                        )
                        AuthFormCard(
                            modifier = Modifier.weight(1.08f),
                            selectedTab = selectedTab,
                            nama = nama,
                            email = email,
                            password = password,
                            confirmPassword = confirmPassword,
                            passwordVisible = passwordVisible,
                            passwordPolicy = passwordPolicy,
                            namaError = namaError,
                            emailError = emailError,
                            passwordError = passwordError,
                            confirmPasswordError = confirmPasswordError,
                            serverError = serverError,
                            sessionNotice = sessionNotice,
                            busyAction = busyAction,
                            isBusy = isBusy,
                            onSelectTab = { nextTab ->
                                selectedTab = nextTab
                                confirmPassword = ""
                                clearAllErrors()
                            },
                            onNamaChange = {
                                nama = it
                                namaError = null
                                serverError = null
                            },
                            onEmailChange = {
                                email = it
                                emailError = null
                                serverError = null
                            },
                            onPasswordChange = {
                                password = it
                                passwordError = null
                                if (confirmPasswordError != null && it == confirmPassword) {
                                    confirmPasswordError = null
                                }
                                serverError = null
                            },
                            onConfirmPasswordChange = {
                                confirmPassword = it
                                confirmPasswordError = null
                                serverError = null
                            },
                            onTogglePasswordVisible = { passwordVisible = !passwordVisible },
                            onOpenForgotPassword = {
                                resetEmail = email.trim()
                                resetError = null
                                showResetDialog = true
                            },
                            onSubmitEmail = { submitEmailForm() },
                            onGoogleSignIn = {
                                clearAllErrors()
                                busyAction = AuthBusyAction.GOOGLE
                                onGoogleSignInClicked(
                                    context = context,
                                    credentialManager = credentialManager,
                                    onAuthSuccess = {
                                        busyAction = AuthBusyAction.NONE
                                        onAuthSuccess()
                                    },
                                    onAuthError = { msg ->
                                        busyAction = AuthBusyAction.NONE
                                        serverError = msg
                                    },
                                    scope = scope,
                                    onAuthCancelled = {
                                        busyAction = AuthBusyAction.NONE
                                    }
                                )
                            }
                        )
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 480.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        AuthHeroHeader(showHighlights = false)
                        AuthFormCard(
                            selectedTab = selectedTab,
                            nama = nama,
                            email = email,
                            password = password,
                            confirmPassword = confirmPassword,
                            passwordVisible = passwordVisible,
                            passwordPolicy = passwordPolicy,
                            namaError = namaError,
                            emailError = emailError,
                            passwordError = passwordError,
                            confirmPasswordError = confirmPasswordError,
                            serverError = serverError,
                            sessionNotice = sessionNotice,
                            busyAction = busyAction,
                            isBusy = isBusy,
                            onSelectTab = { nextTab ->
                                selectedTab = nextTab
                                confirmPassword = ""
                                clearAllErrors()
                            },
                            onNamaChange = {
                                nama = it
                                namaError = null
                                serverError = null
                            },
                            onEmailChange = {
                                email = it
                                emailError = null
                                serverError = null
                            },
                            onPasswordChange = {
                                password = it
                                passwordError = null
                                if (confirmPasswordError != null && it == confirmPassword) {
                                    confirmPasswordError = null
                                }
                                serverError = null
                            },
                            onConfirmPasswordChange = {
                                confirmPassword = it
                                confirmPasswordError = null
                                serverError = null
                            },
                            onTogglePasswordVisible = { passwordVisible = !passwordVisible },
                            onOpenForgotPassword = {
                                resetEmail = email.trim()
                                resetError = null
                                showResetDialog = true
                            },
                            onSubmitEmail = { submitEmailForm() },
                            onGoogleSignIn = {
                                clearAllErrors()
                                busyAction = AuthBusyAction.GOOGLE
                                onGoogleSignInClicked(
                                    context = context,
                                    credentialManager = credentialManager,
                                    onAuthSuccess = {
                                        busyAction = AuthBusyAction.NONE
                                        onAuthSuccess()
                                    },
                                    onAuthError = { msg ->
                                        busyAction = AuthBusyAction.NONE
                                        serverError = msg
                                    },
                                    scope = scope,
                                    onAuthCancelled = {
                                        busyAction = AuthBusyAction.NONE
                                    }
                                )
                            }
                        )
                    }
                }
            }
        }
    }

    if (showResetDialog) {
        val auditColors = LocalAuditColors.current
        AlertDialog(
            onDismissRequest = {
                if (!isSendingReset) {
                    showResetDialog = false
                }
            },
            title = { Text("Atur Ulang Kata Sandi") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = "Masukkan alamat email akun Anda. Kami akan mengirimkan tautan untuk mengatur ulang kata sandi.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = resetEmail,
                        onValueChange = {
                            resetEmail = it
                            if (resetError != null) resetError = null
                        },
                        label = { Text("Alamat Email") },
                        placeholder = { Text("Contoh: budi.santoso@gmail.com") },
                        leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
                        singleLine = true,
                        isError = resetError != null,
                        enabled = !isSendingReset,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Done
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("reset_password_email_input")
                    )

                    if (resetSuccessMessage != null) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(auditColors.tinggiContainer)
                                .border(1.dp, auditColors.tinggiText.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.CheckCircle,
                                contentDescription = null,
                                tint = auditColors.tinggiText,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = resetSuccessMessage.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = auditColors.tinggiText
                            )
                        }
                    }

                    if (resetError != null) {
                        InlineErrorBanner(message = resetError.orEmpty())
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val clean = resetEmail.trim()
                        resetError = null
                        if (!Patterns.EMAIL_ADDRESS.matcher(clean).matches()) {
                            resetError = "Masukkan alamat email yang valid. Contoh: budi.santoso@gmail.com."
                            return@Button
                        }
                        isSendingReset = true
                        sendPasswordReset(
                            email = clean,
                            scope = scope,
                            onNeutralSent = { msg ->
                                isSendingReset = false
                                resetSuccessMessage = msg
                                resetCooldownSeconds = 60
                            },
                            onError = { msg ->
                                isSendingReset = false
                                resetError = msg
                            }
                        )
                    },
                    enabled = !isSendingReset && resetCooldownSeconds == 0,
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("send_reset_password_button")
                ) {
                    if (isSendingReset) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            color = MaterialTheme.colorScheme.onPrimary,
                            strokeWidth = 2.dp
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Mengirim...")
                    } else {
                        Text(
                            if (resetCooldownSeconds > 0) {
                                "Kirim Ulang (${resetCooldownSeconds}d)"
                            } else {
                                "Kirim Tautan"
                            }
                        )
                    }
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showResetDialog = false },
                    enabled = !isSendingReset,
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("close_reset_password_button")
                ) {
                    Text("Tutup")
                }
            }
        )
    }
}

// =============================================================================
// KARTU FORMULIR MASUK / DAFTAR & CHECKLIST KETENTUAN KATA SANDI
// =============================================================================

/**
 * Kartu formulir utama autentikasi yang memuat tab Masuk/Daftar, input dengan contoh pengisian,
 * checklist syarat kata sandi real-time, tombol submit, dan tombol Masuk dengan Google.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuthFormCard(
    selectedTab: Int,
    nama: String,
    email: String,
    password: String,
    confirmPassword: String,
    passwordVisible: Boolean,
    passwordPolicy: PasswordPolicyCheck,
    namaError: String?,
    emailError: String?,
    passwordError: String?,
    confirmPasswordError: String?,
    serverError: String?,
    sessionNotice: String?,
    busyAction: AuthBusyAction,
    isBusy: Boolean,
    onSelectTab: (Int) -> Unit,
    onNamaChange: (String) -> Unit,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onConfirmPasswordChange: (String) -> Unit,
    onTogglePasswordVisible: () -> Unit,
    onOpenForgotPassword: () -> Unit,
    onSubmitEmail: () -> Unit,
    onGoogleSignIn: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isRegister = selectedTab == 1

    EnterpriseCard(
        modifier = modifier.animateContentSize(
            animationSpec = tween(durationMillis = 220, easing = FastOutSlowInEasing)
        )
    ) {
        PrimaryTabRow(selectedTabIndex = selectedTab) {
            Tab(
                selected = selectedTab == 0,
                onClick = { onSelectTab(0) },
                text = { Text("Masuk") },
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tab_login")
            )
            Tab(
                selected = selectedTab == 1,
                onClick = { onSelectTab(1) },
                text = { Text("Daftar") },
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tab_register")
            )
        }

        Spacer(Modifier.height(14.dp))

        Text(
            text = if (isRegister) {
                "Lengkapi data di bawah untuk membuat akun baru dan menerima tautan verifikasi."
            } else {
                "Masuk menggunakan email dan kata sandi yang sudah terdaftar."
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        if (!sessionNotice.isNullOrBlank()) {
            val auditColors = LocalAuditColors.current
            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(auditColors.sedangContainer)
                    .border(1.dp, auditColors.sedangText.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp)
                    .testTag("auth_session_timeout_notice"),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Info,
                    contentDescription = null,
                    tint = auditColors.sedangText,
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = sessionNotice,
                    style = MaterialTheme.typography.bodySmall,
                    color = auditColors.sedangText
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        AnimatedVisibility(
            visible = isRegister,
            enter = expandVertically(tween(200)) + fadeIn(tween(200)),
            exit = shrinkVertically(tween(160)) + fadeOut(tween(140))
        ) {
            Column {
                OutlinedTextField(
                    value = nama,
                    onValueChange = onNamaChange,
                    label = { Text("Nama Lengkap") },
                    placeholder = { Text("Contoh: Budi Santoso") },
                    supportingText = {
                        Text(
                            text = namaError ?: "Gunakan nama asli (minimal 2 huruf, tanpa simbol acak)."
                        )
                    },
                    leadingIcon = { Icon(Icons.Outlined.Person, contentDescription = null) },
                    singleLine = true,
                    isError = namaError != null,
                    enabled = !isBusy,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("input_nama")
                )
                Spacer(Modifier.height(8.dp))
            }
        }

        OutlinedTextField(
            value = email,
            onValueChange = onEmailChange,
            label = { Text("Alamat Email") },
            placeholder = { Text("Contoh: budi.santoso@gmail.com") },
            supportingText = {
                Text(
                    text = emailError ?: if (isRegister) {
                        "Gunakan email aktif karena tautan verifikasi akan dikirim ke sini."
                    } else {
                        "Masukkan email akun Anda yang sudah terverifikasi."
                    }
                )
            },
            leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
            singleLine = true,
            isError = emailError != null,
            enabled = !isBusy,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Email,
                autoCorrectEnabled = false,
                imeAction = ImeAction.Next
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("input_email")
        )

        Spacer(Modifier.height(8.dp))

        OutlinedTextField(
            value = password,
            onValueChange = onPasswordChange,
            label = { Text("Kata Sandi") },
            placeholder = {
                Text(if (isRegister) "Contoh: Verisaka2026" else "Masukkan kata sandi akun Anda")
            },
            supportingText = if (passwordError != null) {
                { Text(passwordError) }
            } else {
                null
            },
            leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
            trailingIcon = {
                IconButton(
                    onClick = onTogglePasswordVisible,
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = if (passwordVisible) {
                            Icons.Outlined.VisibilityOff
                        } else {
                            Icons.Outlined.Visibility
                        },
                        contentDescription = if (passwordVisible) {
                            "Sembunyikan kata sandi"
                        } else {
                            "Tampilkan kata sandi"
                        }
                    )
                }
            },
            visualTransformation = if (passwordVisible) {
                VisualTransformation.None
            } else {
                PasswordVisualTransformation()
            },
            singleLine = true,
            isError = passwordError != null,
            enabled = !isBusy,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Password,
                autoCorrectEnabled = false,
                imeAction = if (isRegister) ImeAction.Next else ImeAction.Done
            ),
            keyboardActions = KeyboardActions(
                onDone = { if (!isRegister) onSubmitEmail() }
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("input_password")
        )

        AnimatedVisibility(
            visible = !isRegister,
            enter = expandVertically(tween(180)) + fadeIn(tween(180)),
            exit = shrinkVertically(tween(140)) + fadeOut(tween(120))
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End
            ) {
                TextButton(
                    onClick = onOpenForgotPassword,
                    enabled = !isBusy,
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("forgot_password_button")
                ) {
                    Text("Lupa Kata Sandi?")
                }
            }
        }

        AnimatedVisibility(
            visible = isRegister,
            enter = expandVertically(tween(200)) + fadeIn(tween(200)),
            exit = shrinkVertically(tween(160)) + fadeOut(tween(140))
        ) {
            Column {
                Spacer(Modifier.height(8.dp))
                PasswordChecklistSection(policy = passwordPolicy)
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = confirmPassword,
                    onValueChange = onConfirmPasswordChange,
                    label = { Text("Konfirmasi Kata Sandi") },
                    placeholder = { Text("Ketik ulang kata sandi yang sama") },
                    supportingText = if (confirmPasswordError != null) {
                        { Text(confirmPasswordError) }
                    } else {
                        null
                    },
                    leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                    visualTransformation = if (passwordVisible) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    singleLine = true,
                    isError = confirmPasswordError != null,
                    enabled = !isBusy,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(onDone = { onSubmitEmail() }),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("input_confirm_password")
                )
            }
        }

        AnimatedVisibility(
            visible = serverError != null,
            enter = expandVertically(tween(180)) + fadeIn(tween(180)),
            exit = shrinkVertically(tween(150)) + fadeOut(tween(120))
        ) {
            val isAlreadyRegistered = serverError?.contains("sudah terdaftar", ignoreCase = true) == true
            Column {
                Spacer(Modifier.height(10.dp))
                InlineErrorBanner(
                    message = serverError.orEmpty(),
                    actionLabel = when {
                        !isRegister -> "Belum punya akun? Daftar sekarang"
                        isAlreadyRegistered -> "Sudah punya akun? Masuk sekarang"
                        else -> null
                    },
                    onAction = when {
                        !isRegister -> ({ onSelectTab(1) })
                        isAlreadyRegistered -> ({ onSelectTab(0) })
                        else -> null
                    }
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        Button(
            onClick = onSubmitEmail,
            enabled = !isBusy,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .testTag("submit_email_auth_button")
        ) {
            if (busyAction == AuthBusyAction.EMAIL_SUBMIT) {
                CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp
                )
                Spacer(Modifier.width(10.dp))
                Text(if (isRegister) "Mendaftarkan akun..." else "Memproses masuk...")
            } else {
                Icon(
                    imageVector = if (isRegister) {
                        Icons.Outlined.PersonAdd
                    } else {
                        Icons.AutoMirrored.Outlined.Login
                    },
                    contentDescription = null,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(if (isRegister) "Daftar Akun Baru" else "Masuk")
            }
        }

        Spacer(Modifier.height(12.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            HorizontalDivider(
                modifier = Modifier.weight(1f),
                color = LocalAuditColors.current.border
            )
            Text(
                text = "atau",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            HorizontalDivider(
                modifier = Modifier.weight(1f),
                color = LocalAuditColors.current.border
            )
        }
        Spacer(Modifier.height(12.dp))

        OutlinedButton(
            onClick = onGoogleSignIn,
            enabled = !isBusy,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .testTag("google_sign_in_button")
        ) {
            if (busyAction == AuthBusyAction.GOOGLE) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    strokeWidth = 2.dp
                )
                Spacer(Modifier.width(8.dp))
                Text("Menghubungkan akun Google...")
            } else {
                Text("Masuk dengan Google")
            }
        }
    }
}

/**
 * Menampilkan checklist 4 syarat kata sandi pendaftaran secara real-time dalam grid 2x2 ringkas.
 */
@Composable
private fun PasswordChecklistSection(policy: PasswordPolicyCheck) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = "Ketentuan kata sandi (tanpa simbol wajib):",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            PasswordRuleItem(
                label = "Minimal 8 karakter",
                satisfied = policy.hasMinLength,
                modifier = Modifier.weight(1f)
            )
            PasswordRuleItem(
                label = "Huruf besar (A–Z)",
                satisfied = policy.hasUppercase,
                modifier = Modifier.weight(1f)
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            PasswordRuleItem(
                label = "Huruf kecil (a–z)",
                satisfied = policy.hasLowercase,
                modifier = Modifier.weight(1f)
            )
            PasswordRuleItem(
                label = "Angka (0–9)",
                satisfied = policy.hasDigit,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

/**
 * Satu baris indikator syarat kata sandi yang berubah warna & ikon secara langsung saat terpenuhi.
 */
@Composable
private fun PasswordRuleItem(
    label: String,
    satisfied: Boolean,
    modifier: Modifier = Modifier
) {
    val auditColors = LocalAuditColors.current
    val tint = if (satisfied) auditColors.tinggiText else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Icon(
            imageVector = if (satisfied) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = tint
        )
    }
}
