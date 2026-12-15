package com.example.pdf

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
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
import com.example.data.ScoringEngine
import com.example.data.findActivity
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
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

    fun printOrSavePdf(context: Context, assessment: SecurityAssessment): Boolean {
        val activity = context.findActivity() ?: return false
        val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return false
        val jobName = "Laporan_Audit_Keamanan_${assessment.id.ifBlank { "Baru" }}"

        val adapter = object : PrintDocumentAdapter() {
            private var pdfDocument: PrintedPdfDocument? = null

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
                    renderAssessmentIntoPdf(doc, assessment)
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

    private fun renderAssessmentIntoPdf(pdf: PdfDocument, assessment: SecurityAssessment) {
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

        fun ensureSpace(neededHeight: Float) {
            if (y + neededHeight > PAGE_HEIGHT - MARGIN) {
                pdf.finishPage(currentPage)
                pageNumber++
                currentPage = pdf.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
                canvas = currentPage.canvas
                y = MARGIN
            }
        }

        // Header Laporan
        canvas.drawText("LAPORAN PENILAIAN KEAMANAN INFORMASI", MARGIN, y + 16f, titlePaint)
        y += 24f
        val subtitleLayout = createStaticLayout(
            "Auditor / Pengguna: ${assessment.userNama}   •   Tanggal: ${ScoringEngine.formatTimestamp(assessment.createdAt)}",
            subtitlePaint,
            CONTENT_WIDTH.toInt()
        )
        canvas.save()
        canvas.translate(MARGIN, y)
        subtitleLayout.draw(canvas)
        canvas.restore()
        y += subtitleLayout.height + 10f

        // Kartu Ringkasan Skor
        val summaryRect = RectF(MARGIN, y, PAGE_WIDTH - MARGIN, y + 74f)
        canvas.drawRoundRect(summaryRect, 8f, 8f, fillLightPaint)
        canvas.drawRoundRect(summaryRect, 8f, 8f, borderPaint)

        val scorePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = statusColor
            textSize = 28f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        canvas.drawText("${ScoringEngine.formatScore(assessment.skorTotal)} / 100", MARGIN + 16f, y + 36f, scorePaint)
        canvas.drawText("Tingkat Kematangan: ${maturity.label.uppercase()}", MARGIN + 16f, y + 56f, bodyBoldPaint)
        y += 92f

        // Grafik & Skor Per Domain
        canvas.drawText("SKOR PER DOMAIN KEAMANAN", MARGIN, y + 12f, sectionPaint)
        y += 22f

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#E2E8F0")
            style = Paint.Style.FILL
        }
        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
        }

        assessment.skorDomain.forEach { (domainName, score) ->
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

        pdf.finishPage(currentPage)
    }

    private fun createStaticLayout(text: String, paint: TextPaint, width: Int): StaticLayout {
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setLineSpacing(2f, 1.0f)
            .build()
    }
}
