export interface Venue {
  id: string
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateVenueInput {
  name: string
  description?: string | null
}

export interface UpdateVenueInput {
  name?: string
  description?: string | null
}
