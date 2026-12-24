"use client";

import Link from "next/link";

export default function PlatformMessagesPage() {
  return (
    <main className="space-y-6 p-4 md:p-8">
      <div>
        <p className="text-sm text-gray-500">Platform Owner</p>
        <h1 className="text-2xl font-bold">Messages</h1>
        <p className="mt-2 text-sm text-gray-500">
          A central place for platform communication.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 p-6 dark:border-gray-700">
        <h2 className="font-semibold">Platform inbox</h2>
        <p className="mt-2 text-sm text-gray-500">
          The inbox page is ready. Sending and receiving messages will be
          enabled after the messaging database and access policies are configured.
        </p>
        <div className="mt-5 rounded-lg bg-gray-50 p-4 text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          No messages are loaded yet.
        </div>
        <Link
          href="/dashboard/schools"
          className="mt-5 inline-block text-sm font-medium text-green-600 hover:underline"
        >
          Open schools →
        </Link>
      </section>
    </main>
  );
}
