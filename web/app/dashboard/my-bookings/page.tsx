import type { Metadata } from "next"

import { DashboardPageHeader } from "@/components/dashboard/page-header"
import {
  BookingsTable,
  type BookingRow,
} from "@/components/dashboard/bookings-table"
import { normalizeBooking, type BookingDetail } from "@/lib/bookings"
import { fetchApi, requireRole } from "@/lib/session"
import { loadTrains } from "@/lib/train-data"
import type { TrainListItem } from "@/lib/trains"

export const metadata: Metadata = {
  title: "My bookings",
}

// The list is per-session data, so it is never statically cached.
export const dynamic = "force-dynamic"

async function loadPassengerBookings(): Promise<{
  bookings: BookingRow[]
  error: string | null
}> {
  try {
    const [bookingsResponse, trainResult] = await Promise.all([
      fetchApi("/api/v1/bookings?page=1&pageSize=100"),
      loadTrains(),
    ])

    if (!bookingsResponse.ok) {
      return {
        bookings: [],
        error: "Could not load your bookings from the API. Try refreshing.",
      }
    }

    const body = await bookingsResponse.json().catch(() => null)
    const rows: unknown[] = Array.isArray(body?.data) ? body.data : []
    const bookings = rows
      .map(normalizeBooking)
      .filter((booking): booking is BookingDetail => booking !== null)

    if (rows.length > 0 && bookings.length === 0) {
      return {
        bookings: [],
        error: "The booking response was not in the expected format.",
      }
    }

    const trainsById = new Map<string, TrainListItem>(
      trainResult.trains.map((train) => [train.id, train])
    )

    return {
      bookings: bookings.map((booking) => ({
        booking,
        train: trainsById.get(booking.trainId) ?? null,
      })),
      error: null,
    }
  } catch {
    return {
      bookings: [],
      error:
        "Could not reach the API. Check that it is running, then try again.",
    }
  }
}

export default async function MyBookingsPage() {
  // UC-010: only the signed-in Passenger may open their own booking history.
  await requireRole(["PASSENGER"], "/dashboard")
  const { bookings, error } = await loadPassengerBookings()

  return (
    <div className="mx-auto max-w-6xl">
      <DashboardPageHeader
        kicker="Your travel"
        title="My bookings"
        description="Your bookings on this account, with the booking reference, train details, passenger names, total paid, and status."
      />

      <BookingsTable bookings={bookings} error={error} />
    </div>
  )
}
