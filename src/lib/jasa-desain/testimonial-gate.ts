export type TestimonialStatus = "pending" | "published" | "rejected" | null;

/** A successful database submission (even one awaiting moderation) satisfies the client gate. */
export function getTestimonialGate(input: {
  projectStatus: string;
  testimonialStatus: TestimonialStatus;
  lookupFailed?: boolean;
  previewMode: boolean;
  previouslyRequired: boolean;
  submittedLocally: boolean;
  dismissedLocally: boolean;
}) {
  const effectiveStatus = input.testimonialStatus ?? (input.submittedLocally ? "pending" : null);
  const completed = !input.previewMode && input.projectStatus === "completed";
  // Do not mistake a failed status query for "no testimonial", or close an
  // already-open required form merely because a later status query failed.
  const ratingRequired = completed && !effectiveStatus && (!input.lookupFailed || input.previouslyRequired);
  const showingSubmittedRating = completed && input.submittedLocally && !input.dismissedLocally;
  return { testimonialStatus: effectiveStatus, ratingRequired, showRatingPopup: ratingRequired || showingSubmittedRating };
}
