import { expect, it } from 'vitest'
import QRCode from 'qrcode'
import { createTicketDocument } from './ticketDocument'

it('embeds a real generated QR image and sample ticket text in a valid PDF', async () => {
  const qr = await QRCode.toDataURL('sample-token', { width: 240, margin: 1 })
  expect(qr).toMatch(/^data:image\/png;base64,/)
  const output = createTicketDocument(qr, 'sample-token').output()
  expect(output).toMatch(/^%PDF-/)
  expect(output).toContain('Sample Event')
  expect(output).toContain('Sample Guest')
  expect(output).toContain('sample-token')
  expect(output).toContain('/Subtype /Image')
})
