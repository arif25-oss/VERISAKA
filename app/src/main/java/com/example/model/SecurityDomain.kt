package com.example.model

/**
 * Definisi 5 domain utama penilaian keamanan informasi, opsi jawaban, dan tingkat kematangan.
 */
enum class SecurityDomain(
    val id: Int,
    val nama: String,
    val subtitle: String
) {
    KEBIJAKAN(
        id = 1,
        nama = "Kebijakan Keamanan",
        subtitle = "Security Policy & Governance"
    ),
    AKSES(
        id = 2,
        nama = "Akses dan Password",
        subtitle = "Access Control & Authentication"
    ),
    DATA_BACKUP(
        id = 3,
        nama = "Keamanan Data dan Backup",
        subtitle = "Data Protection & Recovery"
    ),
    FISIK(
        id = 4,
        nama = "Keamanan Fisik",
        subtitle = "Physical & Environmental Security"
    ),
    INSIDEN(
        id = 5,
        nama = "Penanganan Insiden",
        subtitle = "Incident Response & Continuity"
    );

    companion object {
        fun fromId(id: Int): SecurityDomain =
            entries.firstOrNull { it.id == id } ?: KEBIJAKAN
    }
}

enum class AnswerOption(
    val label: String,
    val score: Int,
    val description: String
) {
    YA("Ya", 100, "Diterapkan penuh & terdokumentasi"),
    SEBAGIAN("Sebagian", 50, "Diterapkan sebagian / belum konsisten"),
    TIDAK("Tidak", 0, "Belum diterapkan sama sekali");

    companion object {
        fun fromString(raw: String): AnswerOption =
            entries.firstOrNull { it.name.equals(raw, ignoreCase = true) || it.label.equals(raw, ignoreCase = true) }
                ?: TIDAK
    }
}

enum class MaturityLevel(
    val label: String,
    val description: String
) {
    RENDAH(
        label = "Rendah",
        description = "Kontrol keamanan dasar masih minim dan berisiko tinggi."
    ),
    SEDANG(
        label = "Sedang",
        description = "Sebagian kontrol telah berjalan, namun perlu standardisasi dan audit rutin."
    ),
    TINGGI(
        label = "Tinggi",
        description = "Tingkat kematangan keamanan baik, terkendali, dan siap diaudit."
    );

    companion object {
        fun fromScore(score: Double): MaturityLevel = when {
            score >= 70.0 -> TINGGI
            score >= 40.0 -> SEDANG
            else -> RENDAH
        }

        fun fromString(raw: String): MaturityLevel =
            entries.firstOrNull { it.label.equals(raw, ignoreCase = true) } ?: RENDAH
    }
}
