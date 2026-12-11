import type { Metadata } from "next"

import Link from "next/link"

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
  title: "Bookings",
}

export const dynamic = "force-dynamic"

const PAGE_SIZE = 100

type BookingSearchParams = {
  page?: string | string[]
}

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value)
  return Number.isSafeInteger(page) && page > 0 ? page : 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

async function loadStaffBookings(page: number): Promise<{
  bookings: BookingRow[]
  error: string | null
  page: number
  totalItems: number
  totalPages: number
}> {
  try {
    const [bookingsResponse, trainResult] = await Promise.all([
      fetchApi(`/api/v1/bookings?page=${page}&pageSize=${PAGE_SIZE}`),
      loadTrains(),
    ])

    if (!bookingsResponse.ok) {
      return {
        bookings: [],
        error: "Could not load bookings from the API. Try refreshing.",
        page,
        totalItems: 0,
        totalPages: 0,
      }
    }

    const body = await bookingsResponse.json().catch(() => null)
    if (
      !isRecord(body) ||
      !Array.isArray(body.data) ||
      !isRecord(body.pagination)
    ) {
      return {
        bookings: [],
        error: "The booking response was not in the expected format.",
        page,
        totalItems: 0,
        totalPages: 0,
      }
    }

    const rows: unknown[] = body.data
    const bookings = rows
      .map(normalizeBooking)
      .filter((booking): booking is BookingDetail => booking !== null)

    if (rows.length > 0 && bookings.length !== rows.length) {
      return {
        bookings: [],
        error: "The booking response was not in the expected format.",
        page,
        totalItems: 0,
        totalPages: 0,
      }
    }

    const trainsById = new Map<string, TrainListItem>(
      trainResult.trains.map((train) => [train.id, train])
    )
    const { page: responsePage, totalItems, totalPages } = body.pagination

    if (
      responsePage !== page ||
      typeof totalItems !== "number" ||
      !Number.isSafeInteger(totalItems) ||
      totalItems < 0 ||
      typeof totalPages !== "number" ||
      !Number.isSafeInteger(totalPages) ||
      totalPages < 0 ||
      typeof body.pagination.hasNext !== "boolean"
    ) {
      return {
        bookings: [],
        error: "The booking response was not in the expected format.",
        page,
        totalItems: 0,
        totalPages: 0,
      }
    }

    return {
      bookings: bookings.map((booking) => ({
        booking,
        train: trainsById.get(booking.trainId) ?? null,
      })),
      error: null,
      page,
      totalItems,
      totalPages,
    }
  } catch {
    return {
      bookings: [],
      error:
        "Could not reach the API. Check that it is running, then try again.",
      page,
      totalItems: 0,
      totalPages: 0,
    }
  }
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<BookingSearchParams>
}) {
  // UC-012: staff may view every booking; passengers use their private history.
  await requireRole(["OPERATOR", "ADMIN"], "/dashboard")
  const requestedPage = parsePage((await searchParams).page)
  let result = await loadStaffBookings(requestedPage)

  if (
    !result.error &&
    result.totalPages > 0 &&
    requestedPage > result.totalPages
  ) {
    result = await loadStaffBookings(result.totalPages)
  }

  return (
    <div className="mx-auto max-w-6xl">
      <DashboardPageHeader
        kicker="Operations"
        title="Bookings"
        description="Review bookings across every passenger account. This is a read-only view; bookings cannot be created, edited, cancelled, or refunded here."
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-navy/65">
          {result.error
            ? "Bookings are unavailable."
            : `${result.totalItems.toLocaleString("en-US")} booking${result.totalItems === 1 ? "" : "s"} across all accounts`}
        </p>
        {result.totalPages > 1 ? (
          <nav aria-label="Booking pages" className="flex items-center gap-2">
            {result.page > 1 ? (
              <Link
                href={`/dashboard/bookings?page=${result.page - 1}`}
                className="border border-navy/20 bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              >
                Previous
              </Link>
            ) : (
              <span className="border border-navy/10 px-3 py-2 text-sm text-navy/40">
                Previous
              </span>
            )}
            <span className="px-1 text-sm text-navy/65">
              Page {result.page} of {result.totalPages}
            </span>
            {result.page < result.totalPages ? (
              <Link
                href={`/dashboard/bookings?page=${result.page + 1}`}
                className="border border-navy/20 bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              >
                Next
              </Link>
            ) : (
              <span className="border border-navy/10 px-3 py-2 text-sm text-navy/40">
                Next
              </span>
            )}
          </nav>
        ) : null}
      </div>

      <BookingsTable
        bookings={result.bookings}
        error={result.error}
        emptyMessage="Bookings from every account will appear here."
      />
    </div>
  )
}
