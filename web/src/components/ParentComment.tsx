"use client";

import { useState } from "react";

const children = [
  {
    id: "amani",
    name: "Amani John",
    className: "Form Two",
  },
  {
    id: "aisha",
    name: "Aisha Mary",
    className: "Class Five",
  },
];

export default function ParentComment() {
  const [selectedChild, setSelectedChild] = useState(children[0].id);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!comment.trim()) {
      return;
    }

    setSubmitted(true);
    setComment("");

    setTimeout(() => {
      setSubmitted(false);
    }, 3000);
  };

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-5">
        <h2 className="font-semibold text-slate-900">
          Parent Comment
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Share your comments or observations about your child&apos;s
          academic progress and development.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-5">
        {/* Child selection */}
        <div>
          <label
            htmlFor="child"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Select Child
          </label>

          <select
            id="child"
            value={selectedChild}
            onChange={(event) => setSelectedChild(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100"
          >
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.name} — {child.className}
              </option>
            ))}
          </select>
        </div>

        {/* Comment */}
        <div className="mt-5">
          <label
            htmlFor="comment"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Your Comment
          </label>

          <textarea
            id="comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Write your comments about your child's progress, behaviour, challenges or areas where you would like the school to provide support..."
            rows={5}
            maxLength={500}
            className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
          />

          <div className="mt-2 text-right text-xs text-slate-400">
            {comment.length}/500
          </div>
        </div>

        {/* Success message */}
        {submitted && (
          <div className="mt-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            ✓ Your comment has been submitted successfully.
          </div>
        )}

        {/* Submit */}
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={!comment.trim()}
            className="rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Send Comment
          </button>
        </div>
      </form>
    </section>
  );
}