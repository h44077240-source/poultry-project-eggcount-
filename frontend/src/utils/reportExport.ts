/**
 * Utility to export and download AI Chat reports in PDF, CSV, and Text formats.
 * Provides clean, professional reports for the KR Group Poultry Farm management system.
 */

export interface ReportExportOptions {
  title?: string
  text: string
  chartData?: any
  dateStr?: string
}

function getSafeDateStr(): string {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function downloadReportAsText(options: ReportExportOptions) {
  const dateStr = options.dateStr || getSafeDateStr()
  const title = options.title || 'KR Poultry Farm Intelligence Report'

  let content = `===================================================================\n`
  content += `       KR GROUP POULTRY FARM MANAGEMENT SYSTEM\n`
  content += `           OFFICIAL FARM INTELLIGENCE REPORT\n`
  content += `===================================================================\n`
  content += `Report Title : ${title}\n`
  content += `Generated At : ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST\n`
  content += `System       : GioTag AI Vision & Egg Verification System\n`
  content += `-------------------------------------------------------------------\n\n`

  if (options.chartData?.metrics && options.chartData.metrics.length > 0) {
    content += `[ KEY PERFORMANCE METRICS ]\n`
    options.chartData.metrics.forEach((m: any) => {
      content += `• ${String(m.label).padEnd(25)} : ${String(m.value).padStart(8)} ${m.unit || ''}\n`
    })
    content += `\n-------------------------------------------------------------------\n\n`
  }

  content += `[ REPORT DETAILS & SUMMARY ]\n`
  content += `${options.text.replace(/•/g, '- ')}\n\n`
  content += `-------------------------------------------------------------------\n`
  content += `Verified by KR Group AI Vision Intelligence Engine.\n`
  content += `===================================================================\n`

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `KR_Farm_Report_${dateStr}.txt`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function downloadReportAsCsv(options: ReportExportOptions) {
  const dateStr = options.dateStr || getSafeDateStr()
  const title = options.title || 'KR Poultry Farm Intelligence Report'

  const rows: Array<[string, string, string, string]> = [
    ['Report Title', title, '', ''],
    ['Generated At', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST', '', ''],
    ['System', 'GioTag KR Poultry Intelligence Platform', '', ''],
    ['', '', '', ''],
    ['Section', 'Metric / Item', 'Value', 'Unit / Note']
  ]

  if (options.chartData?.metrics && options.chartData.metrics.length > 0) {
    options.chartData.metrics.forEach((m: any) => {
      rows.push(['Key Metrics', String(m.label), String(m.value), m.unit || ''])
    })
  }

  // Parse lines from text
  const lines = options.text.split('\n').map((l: string) => l.trim()).filter(Boolean)
  lines.forEach((l: string) => {
    if (l.startsWith('•') || l.startsWith('-')) {
      const parts = l.replace(/^[•\-]\s*/, '').split(':')
      if (parts.length >= 2) {
        rows.push(['Details', parts[0].trim(), parts.slice(1).join(':').trim(), ''])
      } else {
        rows.push(['Details', l.replace(/^[•\-]\s*/, ''), '', ''])
      }
    }
  })

  const csvContent = '\uFEFF' + rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `KR_Farm_Report_${dateStr}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function printReportAsPdf(options: ReportExportOptions) {
  const dateStr = options.dateStr || getSafeDateStr()
  const title = options.title || 'KR Poultry Farm Intelligence Report'
  const timeStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'

  const printWindow = window.open('', '_blank', 'width=850,height=950')
  if (!printWindow) {
    // If popups are blocked on mobile browser, fallback smoothly to text download
    downloadReportAsText(options)
    return
  }

  let metricsHtml = ''
  if (options.chartData?.metrics && options.chartData.metrics.length > 0) {
    metricsHtml = `
      <div class="metrics-grid">
        ${options.chartData.metrics.map((m: any) => `
          <div class="metric-card">
            <div class="metric-label">${m.label}</div>
            <div class="metric-value" style="color: ${m.color || '#0284c7'}">${Number(m.value).toLocaleString()}</div>
            ${m.unit ? `<div class="metric-unit">${m.unit}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `
  }

  const formattedText = options.text
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br/>')
    .replace(/• (.*?)(<br\/>|<\/p>|$)/g, '<li>$1</li>')

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${title} - ${dateStr}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 30px;
      color: #1e293b;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .logo-title h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.5px;
    }
    .logo-title .sub {
      margin-top: 4px;
      font-size: 13px;
      color: #64748b;
    }
    .report-badge {
      text-align: right;
    }
    .badge-tag {
      background: #e0f2fe;
      color: #0369a1;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .badge-date {
      margin-top: 5px;
      font-size: 12px;
      color: #64748b;
    }
    .title-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 18px;
      margin-bottom: 20px;
    }
    .title-banner h2 {
      margin: 0;
      font-size: 16px;
      color: #0f172a;
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .metric-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px;
      text-align: center;
    }
    .metric-label {
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 22px;
      font-weight: 800;
      line-height: 1.1;
    }
    .metric-unit {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 4px;
    }
    .content-box {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 18px;
      font-size: 14px;
      line-height: 1.6;
      color: #334155;
    }
    .content-box p {
      margin: 0 0 12px 0;
    }
    .content-box ul {
      margin: 8px 0 16px 20px;
      padding: 0;
    }
    .content-box li {
      margin-bottom: 6px;
    }
    .footer {
      margin-top: 30px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
    }
    @media print {
      body {
        padding: 0;
      }
      .no-print {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo-title">
      <h1>KR GROUP POULTRY FARM</h1>
      <div class="sub">Farm Intelligence & Live Surveillance Portal</div>
    </div>
    <div class="report-badge">
      <span class="badge-tag">Verified Report</span>
      <div class="badge-date">${timeStr}</div>
    </div>
  </div>

  <div class="title-banner">
    <h2>📊 ${title}</h2>
  </div>

  ${metricsHtml}

  <div class="content-box">
    <p>${formattedText}</p>
  </div>

  <div class="footer">
    <div>GioTag AI Vision Engine • Evidence Integrity Verified</div>
    <div>Page 1 of 1</div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  </script>
</body>
</html>`

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}
