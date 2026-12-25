import { supabase } from '../../../lib/supabase/client'
import type { CreateReservationInput } from '../types'
import type { ReservationRepository } from './ReservationRepository'
export class SupabaseReservationRepository implements ReservationRepository {
  async create(input: CreateReservationInput): Promise<string> {
    const { data, error } = await supabase
      .rpc('create_reservation', {
        p_id: input.requestId,
        p_event_id: input.eventId,
        p_table_id: input.eventTableId,
        p_contact: input.contact.trim(),
        p_guests: input.guests.map((n) => n.trim()),
      })
      .single<{ id: string }>()
    if (error) throw new Error(`Unable to create reservation: ${error.message}`)
    return data.id
  }
}
export const reservationRepository: ReservationRepository = new SupabaseReservationRepository()
