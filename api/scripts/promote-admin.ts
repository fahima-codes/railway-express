import { client, db } from "../src/config/db.ts"

const email = process.argv[2]?.trim()

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:promote -- <registered-account-email>")
  process.exitCode = 1
} else {
  try {
    await client.connect()

    const users = db.collection<{
      email: string
      role?: string
      updatedAt?: Date
    }>("user")
    const matches = await users
      .find({
        email: {
          $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          $options: "i",
        },
      })
      .limit(2)
      .toArray()

    if (matches.length === 0) {
      throw new Error("No registered account found for that email.")
    }
    if (matches.length > 1) {
      throw new Error("More than one account matches that email; no changes made.")
    }

    const user = matches[0]
    if (user.role === "ADMIN") {
      console.log("This account is already an Admin.")
    } else {
      const result = await users.updateOne(
        { _id: user._id },
        { $set: { role: "ADMIN", updatedAt: new Date() } }
      )
      if (result.matchedCount !== 1) {
        throw new Error("The account changed before its role could be updated.")
      }
      console.log("Admin role granted. Sign in with this account's existing password.")
    }
  } catch (error) {
    console.error(
      "Could not grant the Admin role:",
      error instanceof Error ? error.message : error
    )
    process.exitCode = 1
  } finally {
    await client.close()
  }
}
