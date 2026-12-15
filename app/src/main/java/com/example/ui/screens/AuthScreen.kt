/**
 * Halaman autentikasi aplikasi Audit Keamanan Informasi.
 * Menyediakan tab Masuk dan Daftar menggunakan Email & Password, dua tombol Masuk Cepat
 * (Admin & Pengguna) untuk uji coba emulator/demo UAS, serta opsi tambahan Google Sign-In.
 */
package com.example.ui.screens

import android.util.Patterns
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
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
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
import com.example.data.quickSignInOrRegister
import com.example.data.registerWithEmail
import com.example.data.signInWithEmail
import com.example.ui.components.AuthHeroHeader
import com.example.ui.components.EnterpriseCard
import com.example.ui.theme.LocalAuditColors

private enum class AuthBusyAction {
    NONE, EMAIL_SUBMIT, QUICK_ADMIN, QUICK_USER, GOOGLE
}

/**
 * Menampilkan antarmuka autentikasi lengkap (Masuk/Daftar Email, Masuk Cepat Demo, dan Google Sign-In).
 *
 * @param onAuthSuccess Callback yang dipanggil saat sesi pengguna berhasil terautentikasi.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthScreen(
    onAuthSuccess: () -> Unit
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
    var isCheckingAutoSignIn by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        attemptAutoSignIn(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {
                isCheckingAutoSignIn = false
                onAuthSuccess()
            },
            onUnauthenticated = {
                isCheckingAutoSignIn = false
            },
            scope = scope
        )
    }

    val isBusy = busyAction != AuthBusyAction.NONE || isCheckingAutoSignIn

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
                onAuthSuccess = {
                    busyAction = AuthBusyAction.NONE
                    onAuthSuccess()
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
                EnterpriseCard {
                    PrimaryTabRow(selectedTabIndex = selectedTab) {
                        Tab(
                            selected = selectedTab == 0,
                            onClick = {
                                selectedTab = 0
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
                                errorMessage = null
                            },
                            text = { Text("Daftar") },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("tab_register")
                        )
                    }

                    Spacer(Modifier.height(16.dp))

                    if (selectedTab == 1) {
                        OutlinedTextField(
                            value = nama,
                            onValueChange = { nama = it },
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

                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Email") },
                        leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
                        singleLine = true,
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
                        onValueChange = { password = it },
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

                    if (selectedTab == 1) {
                        Spacer(Modifier.height(12.dp))
                        OutlinedTextField(
                            value = confirmPassword,
                            onValueChange = { confirmPassword = it },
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

                    if (errorMessage != null) {
                        Spacer(Modifier.height(12.dp))
                        val auditColors = LocalAuditColors.current
                        EnterpriseCard(
                            containerColor = auditColors.rendahContainer.copy(alpha = 0.4f),
                            borderColor = auditColors.rendahText.copy(alpha = 0.5f)
                        ) {
                            Text(
                                text = errorMessage ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                color = auditColors.rendahText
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
                        if (busyAction == AuthBusyAction.EMAIL_SUBMIT || isCheckingAutoSignIn) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                if (isCheckingAutoSignIn) "Memeriksa sesi..."
                                else if (selectedTab == 0) "Memproses masuk..."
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
                }

                // Bagian Tombol Masuk Cepat (Demo UAS & Emulator) + Opsi Google Sign-In
                EnterpriseCard {
                    Text(
                        text = "Uji Cepat Emulator & Demo UAS",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Otomatis masuk atau mendaftarkan akun pengujian jika belum tersedia.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(12.dp))

                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                errorMessage = null
                                busyAction = AuthBusyAction.QUICK_ADMIN
                                quickSignInOrRegister(
                                    defaultName = "Admin Audit",
                                    email = ADMIN_DEMO_EMAIL,
                                    password = ADMIN_DEMO_PASS,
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
                            },
                            enabled = !isBusy,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .testTag("quick_login_admin_button")
                        ) {
                            if (busyAction == AuthBusyAction.QUICK_ADMIN) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.AdminPanelSettings,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Text("Masuk Cepat: Admin")
                        }

                        OutlinedButton(
                            onClick = {
                                errorMessage = null
                                busyAction = AuthBusyAction.QUICK_USER
                                quickSignInOrRegister(
                                    defaultName = "Pengguna Audit",
                                    email = USER_DEMO_EMAIL,
                                    password = USER_DEMO_PASS,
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
                            },
                            enabled = !isBusy,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .testTag("quick_login_user_button")
                        ) {
                            if (busyAction == AuthBusyAction.QUICK_USER) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.Person,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Text("Masuk Cepat: Pengguna")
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
}

private const val ADMIN_DEMO_EMAIL = "admin@audit.uas"
private const val ADMIN_DEMO_PASS = "Admin12345"
private const val USER_DEMO_EMAIL = "user@audit.uas"
private const val USER_DEMO_PASS = "User12345"
