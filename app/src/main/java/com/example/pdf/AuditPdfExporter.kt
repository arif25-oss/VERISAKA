package com.example.pdf

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.print.pdf.PrintedPdfDocument
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import com.example.R
import com.example.data.AuditIntegrityCrypto
import com.example.data.IntegrityStatus
import com.example.data.ScoringEngine
import com.example.data.findActivity
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.example.model.UserProfile
import java.io.FileOutputStream
import java.io.IOException

/**
 * Generator laporan PDF natif Android menggunakan PdfDocument dan PrintManager
 * tanpa memerlukan izin penyimpanan eksternal tambahan.
 */
object AuditPdfExporter {

    private const val PAGE_WIDTH = 595   // A4 width in points (72 dpi)
    private const val PAGE_HEIGHT = 842  // A4 height in points (72 dpi)
    private const val MARGIN = 40f
    private const val CONTENT_WIDTH = PAGE_WIDTH - (MARGIN * 2)

    // =========================================================================
    // INTEGRASI PRINT MANAGER ANDROID (SIMPAN / CETAK PDF)
    // =========================================================================

    /**
     * Membuka dialog cetak/simpan PDF sistem Android untuk laporan [assessment] dalam ukuran A4.
     * Mengembalikan `false` bila [context] tidak terikat pada Activity atau layanan cetak tidak tersedia.
     */
    fun printOrSavePdf(context: Context, assessment: SecurityAssessment): Boolean {
        val activity = context.findActivity() ?: return false
        val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return false
        val jobName = "Laporan_VERISAKA_${assessment.id.ifBlank { "Baru" }}"

        val adapter = object : PrintDocumentAdapter() {
            private var pdfDocument: PrintedPdfDocument? = null

            /** Menyiapkan dokumen PDF baru dan metadata nama berkas saat atribut cetak ditentukan sistem. */
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes,
                cancellationSignal: CancellationSignal?,
                callback: LayoutResultCallback,
                extras: Bundle?
            ) {
                pdfDocument = PrintedPdfDocument(activity, newAttributes)
                if (cancellationSignal?.isCanceled == true) {
                    callback.onLayoutCancelled()
                    return
                }
                val info = PrintDocumentInfo.Builder("$jobName.pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build()
                callback.onLayoutFinished(info, true)
            }

            /** Merender isi laporan audit ke berkas tujuan lalu selalu menutup [PdfDocument] pada blok finally. */
            override fun onWrite(
                pages: Array<out PageRange>,
                destination: ParcelFileDescriptor,
                cancellationSignal: CancellationSignal?,
                callback: WriteResultCallback
            ) {
                val doc = pdfDocument ?: PrintedPdfDocument(
                    activity,
                    PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build()
                )
                try {
                    renderAssessmentIntoPdf(activity, doc, assessment)
                    doc.writeTo(FileOutputStream(destination.fileDescriptor))
                    callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: IOException) {
                    callback.onWriteFailed(e.message)
                } finally {
                    doc.close()
                    pdfDocument = null
                }
            }
        }

        printManager.print(
            jobName,
            adapter,
            PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .build()
        )
        return true
    }

    /**
     * Membuka dialog cetak/simpan PDF sistem Android untuk laporan rekapitulasi lengkap
     * seluruh hasil audit dari semua pengguna terdaftar (khusus Admin) dalam ukuran A4.
     */
    fun printOrSaveAdminRecapPdf(
        context: Context,
        adminName: String,
        scopeLabel: String,
        assessments: List<SecurityAssessment>,
        users: List<UserProfile>
    ): Boolean {
        val activity = context.findActivity() ?: return false
        val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return false
        val jobName = "Rekap_Audit_VERISAKA_${System.currentTimeMillis() / 1000L}"

        val adapter = object : PrintDocumentAdapter() {
            private var pdfDocument: PrintedPdfDocument? = null

            /** Menyiapkan dokumen PDF rekapitulasi organisasi baru saat atribut cetak ditentukan sistem. */
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes,
                cancellationSignal: CancellationSignal?,
                callback: LayoutResultCallback,
                extras: Bundle?
            ) {
                pdfDocument = PrintedPdfDocument(activity, newAttributes)
                if (cancellationSignal?.isCanceled == true) {
                    callback.onLayoutCancelled()
                    return
                }
                val info = PrintDocumentInfo.Builder("$jobName.pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build()
                callback.onLayoutFinished(info, true)
            }

            /** Merender laporan rekapitulasi lengkap seluruh user terdaftar ke berkas PDF lalu menutup dokumen. */
            override fun onWrite(
                pages: Array<out PageRange>,
                destination: ParcelFileDescriptor,
                cancellationSignal: CancellationSignal?,
                callback: WriteResultCallback
            ) {
                val doc = pdfDocument ?: PrintedPdfDocument(
                    activity,
                    PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build()
                )
                try {
                    renderAdminRecapIntoPdf(
                        context = activity,
                        pdf = doc,
                        adminName = adminName,
                        scopeLabel = scopeLabel,
                        assessments = assessments,
                        users = users
                    )
                    doc.writeTo(FileOutputStream(destination.fileDescriptor))
                    callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: IOException) {
                    callback.onWriteFailed(e.message)
                } finally {
                    doc.close()
                    pdfDocument = null
                }
            }
        }

        printManager.print(
            jobName,
            adapter,
            PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .build()
        )
        return true
    }

    // =========================================================================
    // RENDER HALAMAN A4 (HEADER, RINGKASAN SKOR, 5 PILAR, REKOMENDASI & SEGEL)
    // =========================================================================

    /**
     * Menggambar seluruh elemen laporan resmi VERISAKA ke halaman A4 secara berurutan
     * dengan pemisahan halaman otomatis (pagination) agar teks tidak terpotong di tepi bawah.
     */
    private fun renderAssessmentIntoPdf(
        context: Context,
        pdf: PdfDocument,
        assessment: SecurityAssessment
    ) {
        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 18f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val subtitlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#475569")
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val sectionPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F766E")
            textSize = 13f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val bodyBoldPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 10f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#CBD5E1")
            style = Paint.Style.STROKE
            strokeWidth = 1f
        }
        val fillLightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#F8FAFC")
            style = Paint.Style.FILL
        }

        val footerPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#64748B")
            textSize = 8.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }

        val maturity = MaturityLevel.fromString(assessment.tingkat)
        val statusColor = when (maturity) {
            MaturityLevel.TINGGI -> Color.parseColor("#059669")
            MaturityLevel.SEDANG -> Color.parseColor("#D97706")
            MaturityLevel.RENDAH -> Color.parseColor("#E11D48")
        }

        var pageNumber = 1
        var currentPage = pdf.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
        var canvas = currentPage.canvas
        var y = MARGIN

        /** Menggambar garis batas bawah, identitas laporan, dan nomor halaman pada kaki halaman aktif. */
        fun drawPageFooter(targetCanvas: Canvas, pageNum: Int) {
            val lineY = PAGE_HEIGHT - 34f
            targetCanvas.drawLine(MARGIN, lineY, PAGE_WIDTH - MARGIN, lineY, borderPaint)
            val footerLeft = "VERISAKA  •  Laporan Audit Keamanan Informasi Resmi"
            val footerRight = "Halaman $pageNum"
            targetCanvas.drawText(footerLeft, MARGIN, PAGE_HEIGHT - 20f, footerPaint)
            val rightW = footerPaint.measureText(footerRight)
            targetCanvas.drawText(footerRight, PAGE_WIDTH - MARGIN - rightW, PAGE_HEIGHT - 20f, footerPaint)
        }

        /** Memeriksa sisa ruang vertikal halaman; otomatis menutup halaman lama dan membuka halaman baru bila penuh. */
        fun ensureSpace(neededHeight: Float) {
            if (y + neededHeight > PAGE_HEIGHT - MARGIN - 16f) {
                drawPageFooter(canvas, pageNumber)
                pdf.finishPage(currentPage)
                pageNumber++
                currentPage = pdf.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
                canvas = currentPage.canvas
                y = MARGIN
            }
        }

        // Header Laporan Resmi VERISAKA dengan Logo
        val logoSize = 40f
        val logoGap = 12f
        val logoBitmap = BitmapFactory.decodeResource(
            context.resources,
            R.drawable.ic_launcher_art,
            BitmapFactory.Options().apply { inSampleSize = 4 }
        )
        val headerTextX = if (logoBitmap != null) MARGIN + logoSize + logoGap else MARGIN
        val headerTextWidth = (PAGE_WIDTH - MARGIN - headerTextX).toInt().coerceAtLeast(180)

        if (logoBitmap != null) {
            val logoRect = RectF(MARGIN, y, MARGIN + logoSize, y + logoSize)
            val clipPath = Path().apply { addRoundRect(logoRect, 8f, 8f, Path.Direction.CW) }
            canvas.save()
            canvas.clipPath(clipPath)
            canvas.drawBitmap(logoBitmap, null, logoRect, Paint(Paint.FILTER_BITMAP_FLAG))
            canvas.restore()
            logoBitmap.recycle()
        }

        val titleLayout = createStaticLayout(
            context.getString(R.string.pdf_report_title),
            titlePaint,
            headerTextWidth
        )
        canvas.save()
        canvas.translate(headerTextX, y)
        titleLayout.draw(canvas)
        canvas.restore()

        val brandSubLayout = createStaticLayout(
            context.getString(R.string.pdf_report_subtitle),
            subtitlePaint,
            headerTextWidth
        )
        canvas.save()
        canvas.translate(headerTextX, y + titleLayout.height + 2f)
        brandSubLayout.draw(canvas)
        canvas.restore()

        val headerBlockHeight = maxOf(logoSize, (titleLayout.height + brandSubLayout.height + 4).toFloat())
        y += headerBlockHeight + 8f

        val subtitleLayout = createStaticLayout(
            "Auditor / Pengguna: ${assessment.userNama}   •   Tanggal: ${ScoringEngine.formatTimestamp(assessment.createdAt)}",
            subtitlePaint,
            CONTENT_WIDTH.toInt()
        )
        canvas.save()
        canvas.translate(MARGIN, y)
        subtitleLayout.draw(canvas)
        canvas.restore()
        y += subtitleLayout.height + 8f

        canvas.drawLine(MARGIN, y, PAGE_WIDTH - MARGIN, y, borderPaint)
        y += 12f

        val pillarInsights = ScoringEngine.analyzePillars(assessment.skorDomain)
        val summaryHeight = if (pillarInsights != null) 92f else 74f

        // Kartu Ringkasan Skor
        val summaryRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + summaryHeight)
        canvas.drawRoundRect(summaryRect, 8f, 8f, fillLightPaint)
        canvas.drawRoundRect(summaryRect, 8f, 8f, borderPaint)

        val scorePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = statusColor
            textSize = 28f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        canvas.drawText("${ScoringEngine.formatScore(assessment.skorTotal)} / 100", MARGIN + 16f, y + 36f, scorePaint)
        canvas.drawText("Tingkat Kematangan: ${maturity.label.uppercase()}", MARGIN + 16f, y + 56f, bodyBoldPaint)
        if (pillarInsights != null) {
            val priorityRaw = "Pilar Prioritas (Saka Terlemah): ${pillarInsights.weakest.domainName} (${ScoringEngine.formatScore(pillarInsights.weakest.score)}%)"
            val priorityText = TextUtils.ellipsize(
                priorityRaw,
                subtitlePaint,
                (CONTENT_WIDTH - 32f).coerceAtLeast(120f),
                TextUtils.TruncateAt.END
            ).toString()
            canvas.drawText(priorityText, MARGIN + 16f, y + 76f, subtitlePaint)
        }
        y += summaryHeight + 18f

        // Grafik & Skor Per Domain (Urutan Kanonis 5 Pilar SAKA)
        canvas.drawText("SKOR PER PILAR KEAMANAN (5 PILAR SAKA)", MARGIN, y + 12f, sectionPaint)
        y += 22f

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#E2E8F0")
            style = Paint.Style.FILL
        }
        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
        }

        ScoringEngine.orderDomainScores(assessment.skorDomain).forEach { (domainName, score) ->
            ensureSpace(34f)
            val domainLevel = MaturityLevel.fromScore(score)
            barPaint.color = when (domainLevel) {
                MaturityLevel.TINGGI -> Color.parseColor("#059669")
                MaturityLevel.SEDANG -> Color.parseColor("#D97706")
                MaturityLevel.RENDAH -> Color.parseColor("#E11D48")
            }
            val scoreText = "${ScoringEngine.formatScore(score)}%"
            val scoreW = bodyBoldPaint.measureText(scoreText)
            val safeDomainName = TextUtils.ellipsize(
                domainName,
                bodyBoldPaint,
                (CONTENT_WIDTH - scoreW - 12f).coerceAtLeast(80f),
                TextUtils.TruncateAt.END
            ).toString()
            canvas.drawText(safeDomainName, MARGIN, y + 10f, bodyBoldPaint)
            canvas.drawText(scoreText, PAGE_WIDTH - MARGIN - scoreW, y + 10f, bodyBoldPaint)
            y += 16f

            val trackRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 8f)
            canvas.drawRoundRect(trackRect, 4f, 4f, trackPaint)
            val barWidth = (CONTENT_WIDTH * (score.coerceIn(0.0, 100.0) / 100.0).toFloat()).coerceAtLeast(4f)
            val fillRect = RectF(MARGIN, y, MARGIN + barWidth, y + 8f)
            canvas.drawRoundRect(fillRect, 4f, 4f, barPaint)
            y += 18f
        }

        y += 10f
        ensureSpace(40f)
        canvas.drawText("REKOMENDASI PERBAIKAN", MARGIN, y + 12f, sectionPaint)
        y += 24f

        val groupedRecs = ScoringEngine.groupRecommendations(assessment)
        if (groupedRecs.isEmpty()) {
            ensureSpace(30f)
            canvas.drawText("Seluruh kontrol keamanan mencapai skor maksimal (100). Pertahankan audit berkala.", MARGIN, y + 12f, bodyPaint)
        } else {
            groupedRecs.forEach { (domainName, items) ->
                ensureSpace(32f)
                canvas.drawText(domainName, MARGIN, y + 12f, bodyBoldPaint)
                y += 18f

                items.forEach { item ->
                    val bulletText = "• [${item.displayJawabanLabel()} (${item.skor})] ${item.teksPertanyaan}\n  Rekomendasi: ${item.rekomendasi}"
                    val layout = createStaticLayout(bulletText, bodyPaint, CONTENT_WIDTH.toInt())
                    ensureSpace(layout.height + 10f)
                    canvas.save()
                    canvas.translate(MARGIN, y)
                    layout.draw(canvas)
                    canvas.restore()
                    y += layout.height + 8f
                }
                y += 6f
            }
        }

        // Blok Verifikasi Integritas Kriptografi (SHA-256)
        val integrity = AuditIntegrityCrypto.verify(assessment)
        val sealStatusText = when (integrity.status) {
            IntegrityStatus.VERIFIED -> "TERVERIFIKASI UTUH (SHA-256)"
            IntegrityStatus.TAMPERED -> "PERINGATAN: TERDETEKSI PERUBAHAN DATA"
            IntegrityStatus.LEGACY -> "DOKUMEN PRA-SEGEL (SIDIK JARI DIHITUNG ULANG)"
        }
        val sealColor = when (integrity.status) {
            IntegrityStatus.VERIFIED -> Color.parseColor("#059669")
            IntegrityStatus.TAMPERED -> Color.parseColor("#E11D48")
            IntegrityStatus.LEGACY -> Color.parseColor("#475569")
        }
        val monoPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 8.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL)
        }
        val sealBadgePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = sealColor
            textSize = 9.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }

        val displayHash = integrity.storedHash.ifBlank { integrity.computedHash }
        val hashLayout = createStaticLayout(
            "SHA-256: $displayHash",
            monoPaint,
            (CONTENT_WIDTH - 28f).toInt()
        )
        val sealBoxHeight = 56f + hashLayout.height
        y += 10f
        ensureSpace(sealBoxHeight + 12f)

        val sealRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + sealBoxHeight)
        canvas.drawRoundRect(sealRect, 8f, 8f, fillLightPaint)
        canvas.drawRoundRect(sealRect, 8f, 8f, borderPaint)

        canvas.drawText("VERIFIKASI INTEGRITAS KRIPTOGRAFI (VERISAKA-SHA256-V1)", MARGIN + 14f, y + 18f, bodyBoldPaint)
        canvas.drawText("Status: $sealStatusText   •   Kode: ${integrity.shortCode}", MARGIN + 14f, y + 35f, sealBadgePaint)
        canvas.save()
        canvas.translate(MARGIN + 14f, y + 44f)
        hashLayout.draw(canvas)
        canvas.restore()

        drawPageFooter(canvas, pageNumber)
        pdf.finishPage(currentPage)
    }

    /**
     * Merender laporan rekapitulasi lengkap Admin ke halaman A4 secara berurutan:
     * Ringkasan Eksekutif Organisasi, Daftar Seluruh User Terdaftar & Skor 5 Pilar,
     * serta Rincian Temuan & Rekomendasi Lengkap untuk setiap audit user.
     */
    private fun renderAdminRecapIntoPdf(
        context: Context,
        pdf: PdfDocument,
        adminName: String,
        scopeLabel: String,
        assessments: List<SecurityAssessment>,
        users: List<UserProfile>
    ) {
        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 16.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val subtitlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#475569")
            textSize = 9.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val sectionPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F766E")
            textSize = 12f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val bodyBoldPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 9.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 9f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val monoPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 8.2f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL)
        }
        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#CBD5E1")
            style = Paint.Style.STROKE
            strokeWidth = 1f
        }
        val fillLightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#F8FAFC")
            style = Paint.Style.FILL
        }
        val fillHeaderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#F1F5F9")
            style = Paint.Style.FILL
        }
        val footerPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#64748B")
            textSize = 8.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }

        var pageNumber = 1
        var currentPage = pdf.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
        var canvas = currentPage.canvas
        var y = MARGIN

        fun drawPageFooter(targetCanvas: Canvas, pageNum: Int) {
            val lineY = PAGE_HEIGHT - 34f
            targetCanvas.drawLine(MARGIN, lineY, PAGE_WIDTH - MARGIN, lineY, borderPaint)
            val footerLeft = "VERISAKA  •  Laporan Rekapitulasi Audit Organisasi"
            val footerRight = "Halaman $pageNum"
            targetCanvas.drawText(footerLeft, MARGIN, PAGE_HEIGHT - 20f, footerPaint)
            val rightW = footerPaint.measureText(footerRight)
            targetCanvas.drawText(footerRight, PAGE_WIDTH - MARGIN - rightW, PAGE_HEIGHT - 20f, footerPaint)
        }

        fun ensureSpace(neededHeight: Float) {
            if (y + neededHeight > PAGE_HEIGHT - MARGIN - 18f) {
                drawPageFooter(canvas, pageNumber)
                pdf.finishPage(currentPage)
                pageNumber++
                currentPage = pdf.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
                canvas = currentPage.canvas
                y = MARGIN
            }
        }

        fun drawWrapped(text: String, paint: TextPaint, xOffset: Float = 0f, bottomGap: Float = 6f) {
            val maxW = (CONTENT_WIDTH - xOffset).toInt().coerceAtLeast(100)
            val layout = createStaticLayout(text, paint, maxW)
            ensureSpace(layout.height + bottomGap)
            canvas.save()
            canvas.translate(MARGIN + xOffset, y)
            layout.draw(canvas)
            canvas.restore()
            y += layout.height + bottomGap
        }

        // Kop Resmi VERISAKA
        val logoSize = 38f
        val logoGap = 12f
        val logoBitmap = BitmapFactory.decodeResource(
            context.resources,
            R.drawable.ic_launcher_art,
            BitmapFactory.Options().apply { inSampleSize = 4 }
        )
        val headerTextX = if (logoBitmap != null) MARGIN + logoSize + logoGap else MARGIN
        val headerTextWidth = (PAGE_WIDTH - MARGIN - headerTextX).toInt().coerceAtLeast(180)
        if (logoBitmap != null) {
            val logoRect = RectF(MARGIN, y, MARGIN + logoSize, y + logoSize)
            val clipPath = Path().apply { addRoundRect(logoRect, 8f, 8f, Path.Direction.CW) }
            canvas.save()
            canvas.clipPath(clipPath)
            canvas.drawBitmap(logoBitmap, null, logoRect, Paint(Paint.FILTER_BITMAP_FLAG))
            canvas.restore()
            logoBitmap.recycle()
        }

        val titleLayout = createStaticLayout(
            "VERISAKA — Laporan Rekapitulasi Audit Organisasi",
            titlePaint,
            headerTextWidth
        )
        canvas.save()
        canvas.translate(headerTextX, y)
        titleLayout.draw(canvas)
        canvas.restore()

        val subLayout = createStaticLayout(
            "Rekap Lengkap Seluruh Hasil Audit & Rekomendasi Perbaikan (ISO/IEC 27001 · 5 Pilar SAKA)",
            subtitlePaint,
            headerTextWidth
        )
        canvas.save()
        canvas.translate(headerTextX, y + titleLayout.height + 2f)
        subLayout.draw(canvas)
        canvas.restore()

        y += maxOf(logoSize, (titleLayout.height + subLayout.height + 4).toFloat()) + 8f
        drawWrapped(
            "Dicetak oleh: ${adminName.ifBlank { "Administrator" }}  •  Tanggal: ${ScoringEngine.formatTimestamp(com.google.firebase.Timestamp.now())}  •  Cakupan: $scopeLabel",
            subtitlePaint,
            bottomGap = 8f
        )
        canvas.drawLine(MARGIN, y, PAGE_WIDTH - MARGIN, y, borderPaint)
        y += 12f

        // 1. RINGKASAN EKSEKUTIF ORGANISASI
        val usersById = users.associateBy { it.userId.ifBlank { it.id } }
        val assessmentsByUser = assessments.groupBy { it.userId }
        val adminCount = users.count { it.isAdminRole }
        val memberCount = (users.size - adminCount).coerceAtLeast(0)
        val auditedUsersCount = users.count { u ->
            val uid = u.userId.ifBlank { u.id }
            assessmentsByUser[uid]?.isNotEmpty() == true
        }
        val unauditedUsersCount = (users.size - auditedUsersCount).coerceAtLeast(0)
        val avgScore = if (assessments.isEmpty()) 0.0 else assessments.map { it.skorTotal }.average()
        val avgMaturity = MaturityLevel.fromScore(avgScore)
        val tinggiCount = assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.TINGGI }
        val sedangCount = assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.SEDANG }
        val rendahCount = assessments.count { MaturityLevel.fromString(it.tingkat) == MaturityLevel.RENDAH }

        val avgPillarsSummary = SecurityDomain.entries.joinToString("  ·  ") { dom ->
            val domValues = assessments.mapNotNull { it.skorDomain[dom.nama] }
            val avgDom = if (domValues.isEmpty()) null else domValues.average()
            "P${dom.id} ${if (avgDom != null) "${ScoringEngine.formatScore(avgDom)}%" else "—"}"
        }

        ensureSpace(112f)
        canvas.drawText("1. RINGKASAN EKSEKUTIF ORGANISASI", MARGIN, y + 11f, sectionPaint)
        y += 18f

        val execRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 84f)
        canvas.drawRoundRect(execRect, 8f, 8f, fillLightPaint)
        canvas.drawRoundRect(execRect, 8f, 8f, borderPaint)

        canvas.drawText(
            "Total Akun Terdaftar: ${users.size} ($adminCount Admin, $memberCount Pengguna)   •   Sudah Audit: $auditedUsersCount   •   Belum Audit: $unauditedUsersCount",
            MARGIN + 12f,
            y + 20f,
            bodyBoldPaint
        )
        canvas.drawText(
            "Total Laporan Audit: ${assessments.size}   •   Rata-rata Skor: ${if (assessments.isEmpty()) "—" else "${ScoringEngine.formatScore(avgScore)}% (${avgMaturity.label})"}",
            MARGIN + 12f,
            y + 38f,
            bodyBoldPaint
        )
        canvas.drawText(
            "Distribusi Tingkat: $tinggiCount Tinggi  |  $sedangCount Sedang  |  $rendahCount Rendah",
            MARGIN + 12f,
            y + 56f,
            bodyPaint
        )
        canvas.drawText(
            "Rata-rata 5 Pilar SAKA: $avgPillarsSummary",
            MARGIN + 12f,
            y + 73f,
            subtitlePaint
        )
        y += 98f

        // 2. DAFTAR USER TERDAFTAR & RINGKASAN SKOR 5 PILAR
        ensureSpace(46f)
        canvas.drawText("2. RINGKASAN PENGGUNA TERDAFTAR & SKOR 5 PILAR", MARGIN, y + 11f, sectionPaint)
        y += 18f

        if (users.isEmpty()) {
            drawWrapped("Belum ada data pengguna terdaftar.", bodyPaint, bottomGap = 10f)
        } else {
            // Header tabel ringkas
            ensureSpace(24f)
            val thRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 20f)
            canvas.drawRect(thRect, fillHeaderPaint)
            canvas.drawRect(thRect, borderPaint)
            canvas.drawText("No", MARGIN + 6f, y + 13f, bodyBoldPaint)
            canvas.drawText("Nama & Email Pengguna", MARGIN + 28f, y + 13f, bodyBoldPaint)
            canvas.drawText("Audit", MARGIN + 255f, y + 13f, bodyBoldPaint)
            canvas.drawText("Skor & Tingkat", MARGIN + 295f, y + 13f, bodyBoldPaint)
            canvas.drawText("Skor 5 Pilar (P1..P5)", MARGIN + 390f, y + 13f, bodyBoldPaint)
            y += 22f

            users.forEachIndexed { idx, user ->
                val uid = user.userId.ifBlank { user.id }
                val userAudits = assessmentsByUser[uid].orEmpty()
                val latestAudit = userAudits.firstOrNull()
                val roleLabel = if (user.isAdminRole) "Admin" else "Pengguna"
                val latestScoreStr = if (latestAudit != null) {
                    "${ScoringEngine.formatScore(latestAudit.skorTotal)}% (${MaturityLevel.fromString(latestAudit.tingkat).label})"
                } else {
                    "Belum Audit"
                }
                val pillarCompact = if (latestAudit != null) {
                    SecurityDomain.entries.joinToString(" ") { dom ->
                        val v = latestAudit.skorDomain[dom.nama]
                        if (v != null) "${v.toInt()}" else "-"
                    }
                } else {
                    "—"
                }

                ensureSpace(30f)
                val rowRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 28f)
                if (idx % 2 == 1) canvas.drawRect(rowRect, fillLightPaint)
                canvas.drawLine(MARGIN, y + 28f, PAGE_WIDTH - MARGIN, y + 28f, borderPaint)

                canvas.drawText("${idx + 1}", MARGIN + 6f, y + 12f, bodyPaint)
                val safeName = TextUtils.ellipsize(
                    "${user.nama.ifBlank { "Pengguna" }} ($roleLabel)",
                    bodyBoldPaint,
                    220f,
                    TextUtils.TruncateAt.END
                ).toString()
                val safeEmail = TextUtils.ellipsize(
                    user.email.ifBlank { "-" },
                    subtitlePaint,
                    220f,
                    TextUtils.TruncateAt.END
                ).toString()
                canvas.drawText(safeName, MARGIN + 28f, y + 11f, bodyBoldPaint)
                canvas.drawText(safeEmail, MARGIN + 28f, y + 23f, subtitlePaint)
                canvas.drawText("${userAudits.size}x", MARGIN + 258f, y + 15f, bodyPaint)
                canvas.drawText(latestScoreStr, MARGIN + 295f, y + 15f, bodyBoldPaint)
                canvas.drawText(pillarCompact, MARGIN + 390f, y + 15f, monoPaint)
                y += 28f
            }
            y += 12f
        }

        // 3. RINCIAN HASIL & DAFTAR TEMUAN REKOMENDASI PER AUDIT USER
        ensureSpace(44f)
        canvas.drawText("3. RINCIAN HASIL & TEMUAN REKOMENDASI PER AUDIT PENGGUNA", MARGIN, y + 11f, sectionPaint)
        y += 20f

        if (assessments.isEmpty()) {
            drawWrapped("Belum ada hasil audit yang masuk pada cakupan ini.", bodyPaint, bottomGap = 10f)
        } else {
            assessments.forEachIndexed { idx, assessment ->
                val profile = usersById[assessment.userId]
                val emailText = profile?.email?.takeIf { it.isNotBlank() }?.let { " ($it)" } ?: ""
                val maturity = MaturityLevel.fromString(assessment.tingkat)
                val integrity = AuditIntegrityCrypto.verify(assessment)
                val sealStatus = when (integrity.status) {
                    IntegrityStatus.VERIFIED -> "Terverifikasi"
                    IntegrityStatus.TAMPERED -> "Perubahan Data"
                    IntegrityStatus.LEGACY -> "Pra-Segel"
                }

                // Header Kartu Audit
                ensureSpace(64f)
                val headerRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 48f)
                canvas.drawRoundRect(headerRect, 6f, 6f, fillHeaderPaint)
                canvas.drawRoundRect(headerRect, 6f, 6f, borderPaint)

                val auditHeader = TextUtils.ellipsize(
                    "Audit #${idx + 1} — ${assessment.userNama.ifBlank { "Pengguna" }}$emailText",
                    bodyBoldPaint,
                    CONTENT_WIDTH - 24f,
                    TextUtils.TruncateAt.END
                ).toString()
                canvas.drawText(auditHeader, MARGIN + 10f, y + 15f, bodyBoldPaint)
                canvas.drawText(
                    "Tanggal: ${ScoringEngine.formatTimestamp(assessment.createdAt)}  •  Skor: ${ScoringEngine.formatScore(assessment.skorTotal)} / 100 (${maturity.label})  •  SHA-256: ${integrity.shortCode} ($sealStatus)",
                    MARGIN + 10f,
                    y + 30f,
                    subtitlePaint
                )
                val domainLine = ScoringEngine.orderDomainScores(assessment.skorDomain)
                    .entries
                    .joinToString(" · ") { (name, sc) -> "$name ${ScoringEngine.formatScore(sc)}%" }
                val safeDomainLine = TextUtils.ellipsize(
                    domainLine.ifBlank { "Skor per domain tidak tersedia" },
                    monoPaint,
                    CONTENT_WIDTH - 24f,
                    TextUtils.TruncateAt.END
                ).toString()
                canvas.drawText(safeDomainLine, MARGIN + 10f, y + 42f, monoPaint)
                y += 54f

                val groupedRecs = ScoringEngine.groupRecommendations(assessment)
                if (groupedRecs.isEmpty()) {
                    drawWrapped(
                        "✓ Seluruh kontrol keamanan mencapai skor maksimal (100). Tidak ada temuan rekomendasi tertunda.",
                        bodyPaint,
                        xOffset = 8f,
                        bottomGap = 10f
                    )
                } else {
                    val totalFindings = groupedRecs.values.sumOf { it.size }
                    drawWrapped(
                        "Temuan & Rekomendasi Perbaikan ($totalFindings butir):",
                        bodyBoldPaint,
                        xOffset = 8f,
                        bottomGap = 4f
                    )
                    groupedRecs.forEach { (domainName, items) ->
                        drawWrapped(
                            "$domainName (${items.size} temuan)",
                            bodyBoldPaint,
                            xOffset = 12f,
                            bottomGap = 3f
                        )
                        items.forEach { item ->
                            val findingText =
                                "• [Butir #${item.urutan} · ${item.displayJawabanLabel()} (${item.skor})] ${item.teksPertanyaan}\n  Rekomendasi: ${item.rekomendasi}"
                            drawWrapped(findingText, bodyPaint, xOffset = 18f, bottomGap = 5f)
                        }
                    }
                    y += 6f
                }
            }
        }

        drawPageFooter(canvas, pageNumber)
        pdf.finishPage(currentPage)
    }

    /**
     * Membentuk [StaticLayout] multibaris dengan lebar tetap agar teks panjang otomatis terbungkus rapi di kanvas PDF.
     */
    private fun createStaticLayout(text: String, paint: TextPaint, width: Int): StaticLayout {
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setLineSpacing(2f, 1.0f)
            .build()
    }
}
