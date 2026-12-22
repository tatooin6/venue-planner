import type { Venue, CreateVenueInput, UpdateVenueInput } from '../types/venue'

export interface VenueRepository {
  findAll(): Promise<Venue[]>
  findById(id: string): Promise<Venue | null>
  create(input: CreateVenueInput): Promise<Venue>
  update(id: string, input: UpdateVenueInput): Promise<Venue>
  delete(id: string): Promise<void>
}
