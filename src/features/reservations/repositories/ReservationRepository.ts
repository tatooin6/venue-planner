import type { CreateReservationInput } from '../types'
export interface ReservationRepository {
  create(input: CreateReservationInput): Promise<string>
}
