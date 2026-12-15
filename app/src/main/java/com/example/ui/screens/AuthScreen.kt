/**
 * Halaman autentikasi aplikasi VERISAKA.
 * Menyediakan tab Masuk dan Daftar menggunakan Email & Kata Sandi serta opsi Google Sign-In.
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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.outlined.CheckCircle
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
import com.example.data.attemptAutoSignIn
import com.example.data.onGoogleSignInClicked
import com.example.data.registerWithEmail
import com.example.data.sendPasswordReset
import com.example.data.signInWithEmail
import com.example.ui.components.AuthHeroHeader
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.InlineErrorBanner
import com.example.ui.theme.LocalAuditColors
import kotlinx.coroutines.delay

private enum class AuthBusyAction {
    NONE, EMAIL_SUBMIT, GOOGLE
}

/**
 * Menampilkan antarmuka autentikasi lengkap (Masuk/Daftar Email dan Google Sign-In).
 *
 * @param onAuthSuccess Callback yang dipanggil saat sesi pengguna berhasil terautentikasi.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthScreen(
    skipAutoSignIn: Boolean = false,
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
    var errorMessage by remember { mutableStateOf<String?>(null) }

    var showResetDialog by remember { mutableStateOf(false) }
    var resetEmail by remember { mutableStateOf("") }
    var resetCooldownSeconds by remember { mutableIntStateOf(0) }
    var isSendingReset by remember { mutableStateOf(false) }
    var resetError by remember { mutableStateOf<String?>(null) }
    var resetSuccessMessage by remember { mutableStateOf<String?>(null) }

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

    fun submitEmailForm() {
        val cleanEmail = email.trim()
        val cleanNama = nama.trim()
        errorMessage = null

        if (selectedTab == 1 && cleanNama.length < 2) {
            errorMessage = "Nama lengkap minimal 2 karakter."
            return
        }
        if (!Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            errorMessage = "Masukkan alamat email yang valid."
            return
        }
        if (password.length < 6) {
            errorMessage = "Kata sandi minimal 6 karakter."
            return
        }
        if (selectedTab == 1 && password != confirmPassword) {
            errorMessage = "Konfirmasi kata sandi tidak cocok."
            return
        }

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
                    errorMessage = msg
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
                    errorMessage = msg
                }
            )
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 20.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 520.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Header perisai vektor dinamis yang menyatu dengan tema gelap & terang
                AuthHeroHeader()

                // Kartu form Masuk / Daftar Email & Password
                EnterpriseCard(
                    modifier = Modifier.animateContentSize(
                        animationSpec = tween(durationMillis = 240, easing = FastOutSlowInEasing)
                    )
                ) {
                    PrimaryTabRow(selectedTabIndex = selectedTab) {
                        Tab(
                            selected = selectedTab == 0,
                            onClick = {
                                selectedTab = 0
                                confirmPassword = ""
                                errorMessage = null
                            },
                            text = { Text("Masuk") },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("tab_login")
                        )
                        Tab(
                            selected = selectedTab == 1,
                            onClick = {
                                selectedTab = 1
                                confirmPassword = ""
                                errorMessage = null
                            },
                            text = { Text("Daftar") },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("tab_register")
                        )
                    }

                    Spacer(Modifier.height(16.dp))

                    AnimatedVisibility(
                        visible = selectedTab == 1,
                        enter = expandVertically(tween(220)) + fadeIn(tween(220)),
                        exit = shrinkVertically(tween(180)) + fadeOut(tween(150))
                    ) {
                        Column {
                            OutlinedTextField(
                                value = nama,
                                onValueChange = {
                                    nama = it
                                    if (errorMessage != null) errorMessage = null
                                },
                                label = { Text("Nama Lengkap") },
                                leadingIcon = { Icon(Icons.Outlined.Person, contentDescription = null) },
                                singleLine = true,
                                enabled = !isBusy,
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("input_nama")
                            )
                            Spacer(Modifier.height(12.dp))
                        }
                    }

                    OutlinedTextField(
                        value = email,
                        onValueChange = {
                            email = it
                            if (errorMessage != null) errorMessage = null
                        },
                        label = { Text("Email") },
                        leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
                        singleLine = true,
                        isError = errorMessage != null,
                        enabled = !isBusy,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Next
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("input_email")
                    )

                    Spacer(Modifier.height(12.dp))

                    OutlinedTextField(
                        value = password,
                        onValueChange = {
                            password = it
                            if (errorMessage != null) errorMessage = null
                        },
                        label = { Text("Kata Sandi") },
                        leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                        trailingIcon = {
                            IconButton(
                                onClick = { passwordVisible = !passwordVisible },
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
                        isError = errorMessage != null,
                        enabled = !isBusy,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = if (selectedTab == 0) ImeAction.Done else ImeAction.Next
                        ),
                        keyboardActions = KeyboardActions(
                            onDone = { if (selectedTab == 0) submitEmailForm() }
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("input_password")
                    )

                    AnimatedVisibility(
                        visible = selectedTab == 0,
                        enter = expandVertically(tween(180)) + fadeIn(tween(180)),
                        exit = shrinkVertically(tween(140)) + fadeOut(tween(120))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(
                                onClick = {
                                    resetEmail = email.trim()
                                    resetError = null
                                    showResetDialog = true
                                },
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
                        visible = selectedTab == 1,
                        enter = expandVertically(tween(220)) + fadeIn(tween(220)),
                        exit = shrinkVertically(tween(180)) + fadeOut(tween(150))
                    ) {
                        Column {
                            Spacer(Modifier.height(12.dp))
                            OutlinedTextField(
                                value = confirmPassword,
                                onValueChange = {
                                    confirmPassword = it
                                    if (errorMessage != null) errorMessage = null
                                },
                                label = { Text("Konfirmasi Kata Sandi") },
                                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                                visualTransformation = if (passwordVisible) {
                                    VisualTransformation.None
                                } else {
                                    PasswordVisualTransformation()
                                },
                                singleLine = true,
                                enabled = !isBusy,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Password,
                                    imeAction = ImeAction.Done
                                ),
                                keyboardActions = KeyboardActions(onDone = { submitEmailForm() }),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("input_confirm_password")
                            )
                        }
                    }

                    AnimatedVisibility(
                        visible = errorMessage != null,
                        enter = expandVertically(tween(200)) + fadeIn(tween(200)),
                        exit = shrinkVertically(tween(160)) + fadeOut(tween(140))
                    ) {
                        Column {
                            Spacer(Modifier.height(12.dp))
                            InlineErrorBanner(
                                message = errorMessage ?: "",
                                actionLabel = if (selectedTab == 0) "Belum punya akun? Daftar sekarang" else null,
                                onAction = if (selectedTab == 0) {
                                    {
                                        selectedTab = 1
                                        confirmPassword = ""
                                        errorMessage = null
                                    }
                                } else {
                                    null
                                }
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))

                    Button(
                        onClick = { submitEmailForm() },
                        enabled = !isBusy,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 50.dp)
                            .testTag("submit_email_auth_button")
                    ) {
                        if (busyAction == AuthBusyAction.EMAIL_SUBMIT) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                if (selectedTab == 0) "Memproses masuk..."
                                else "Mendaftarkan akun..."
                            )
                        } else {
                            Icon(
                                imageVector = if (selectedTab == 0) {
                                    Icons.AutoMirrored.Outlined.Login
                                } else {
                                    Icons.Outlined.PersonAdd
                                },
                                contentDescription = null,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(if (selectedTab == 0) "Masuk" else "Daftar Akun Baru")
                        }
                    }

                    Spacer(Modifier.height(14.dp))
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
                    Spacer(Modifier.height(14.dp))

                    OutlinedButton(
                        onClick = {
                            errorMessage = null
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
                                    errorMessage = msg
                                },
                                scope = scope,
                                onAuthCancelled = {
                                    busyAction = AuthBusyAction.NONE
                                }
                            )
                        },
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
                        label = { Text("Email") },
                        leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
                        singleLine = true,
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
                            resetError = "Masukkan alamat email yang valid."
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
