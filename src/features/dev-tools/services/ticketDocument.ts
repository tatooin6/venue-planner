import { jsPDF } from 'jspdf'

export function createTicketDocument(qrDataUrl: string, token: string): jsPDF {
  const pdf = new jsPDF()
  pdf.setFontSize(20)
  pdf.text('Sample Event', 20, 25)
  pdf.setFontSize(13)
  pdf.text('Guest: Sample Guest', 20, 40)
  pdf.text('Table: 4', 20, 50)
  pdf.addImage(qrDataUrl, 'PNG', 20, 65, 70, 70)
  pdf.setFontSize(8)
  pdf.text(`Token: ${token}`, 20, 145)
  return pdf
}
