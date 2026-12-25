export interface Guest {
  id: string
  name: string
}
export interface Reservation {
  id: string
  eventId: string
  eventTableId: string
  contact: string
  guests: Guest[]
  createdAt: string
}
export interface CreateReservationInput {
  requestId: string
  eventId: string
  eventTableId: string
  contact: string
  guests: string[]
}
