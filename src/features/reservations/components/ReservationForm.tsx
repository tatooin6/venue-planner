import { useRef, useState } from 'react'
import type { EventTable } from '../../events/types'
import { availability } from '../../events/services/eventLayout'
import { reservationRepository } from '../repositories/SupabaseReservationRepository'
interface Props {
  eventId: string
  tables: EventTable[]
  onSaved: () => void
  onRefresh: () => void
  onCancel: () => void
}
export function ReservationForm({ eventId, tables, onSaved, onRefresh, onCancel }: Props) {
  const [contact, setContact] = useState(''),
    [guests, setGuests] = useState([{ id: crypto.randomUUID(), name: '' }]),
    [tableId, setTableId] = useState(''),
    [review, setReview] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string>()
  const request = useRef(crypto.randomUUID()),
    busy = useRef(false)
  const selected = tables.find((t) => t.id === tableId)
  const valid =
    !!contact.trim() &&
    guests.length > 0 &&
    guests.every((g) => g.name.trim()) &&
    !!selected &&
    availability(selected) >= guests.length
  function changed() {
    request.current = crypto.randomUUID()
    setError(undefined)
    setReview(false)
  }
  async function save() {
    if (busy.current) return
    if (!valid) {
      setError('Complete all names and choose a table with enough seats.')
      setReview(false)
      return
    }
    busy.current = true
    setPending(true)
    setError(undefined)
    try {
      await reservationRepository.create({
        requestId: request.current,
        eventId,
        eventTableId: tableId,
        contact,
        guests: guests.map((g) => g.name),
      })
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create reservation.')
      onRefresh()
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <section className="space-y-4 rounded border bg-white p-4" aria-labelledby="reservation-title">
      <h2 id="reservation-title" className="text-xl">
        New Reservation
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) {
            setError('Complete all names and choose a table with enough seats.')
            return
          }
          if (review) void save()
          else setReview(true)
        }}
      >
        <fieldset disabled={pending} className="space-y-4">
          {!review ? (
            <>
              <label className="block">
                Contact{' '}
                <input
                  required
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value)
                    changed()
                  }}
                  className="border p-2"
                />
              </label>
              <h3>Guests (only these guests occupy seats)</h3>
              {guests.map((g, i) => (
                <div className="flex gap-3" key={g.id}>
                  <label>
                    Guest {i + 1}{' '}
                    <input
                      required
                      value={g.name}
                      onChange={(e) => {
                        setGuests((current) =>
                          current.map((v) => (v.id === g.id ? { ...v, name: e.target.value } : v)),
                        )
                        changed()
                      }}
                      className="border p-2"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove guest ${i + 1}`}
                    onClick={() => {
                      setGuests((current) => current.filter((v) => v.id !== g.id))
                      changed()
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setGuests((current) => [...current, { id: crypto.randomUUID(), name: '' }])
                  changed()
                }}
              >
                + Add guest
              </button>
              <fieldset className="space-y-2">
                <legend>Select table</legend>
                {tables.map((t) => {
                  const insufficient = availability(t) < guests.length || guests.length === 0
                  const description = `table-${t.id}-availability`
                  return (
                    <div key={t.id}>
                      <button
                        type="button"
                        aria-pressed={tableId === t.id}
                        aria-disabled={insufficient}
                        aria-describedby={description}
                        title={
                          insufficient
                            ? 'Not enough available seats for this group.'
                            : `${availability(t)} seats available`
                        }
                        className={`rounded border p-2 ${insufficient ? 'border-amber-600 bg-amber-50 text-slate-600' : tableId === t.id ? 'bg-blue-100' : 'bg-white'}`}
                        onClick={() => {
                          if (!insufficient) {
                            setTableId(t.id)
                            changed()
                          }
                        }}
                      >
                        Table {t.number} · {availability(t)} free
                      </button>
                      <p id={description} className="text-sm">
                        {insufficient ? 'Not enough seats for this group. ' : ''}
                        {t.reserved}/{t.capacity} occupied.
                      </p>
                    </div>
                  )
                })}
                {tables.length === 0 && (
                  <p>This event has no tables. Reservations cannot be created.</p>
                )}
              </fieldset>
            </>
          ) : (
            <section aria-label="Confirm reservation">
              <h3 className="font-semibold">Confirm reservation</h3>
              <p>Contact: {contact}</p>
              <p>
                Table {selected?.number} · {guests.length} guests
              </p>
              <ul>
                {guests.map((g) => (
                  <li key={g.id}>{g.name}</li>
                ))}
              </ul>
              <p>The contact only occupies a seat if included in Guests.</p>
              {!valid && (
                <p role="alert">
                  Availability changed. Go back and choose a table with enough seats.
                </p>
              )}
            </section>
          )}
          <div className="flex gap-4">
            {review && (
              <button type="button" onClick={() => setReview(false)}>
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={!valid || pending}
              className="rounded bg-blue-600 p-2 text-white disabled:opacity-50"
            >
              {pending ? 'Saving...' : review ? 'Confirm Reservation' : 'Review Reservation'}
            </button>
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </section>
  )
}
