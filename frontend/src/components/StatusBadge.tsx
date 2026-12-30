/**
 * Accessible status badge pairing signal tint with icon and explicit text label.
 */

import { CheckCircle2, Clock, PauseCircle } from "lucide-react";
import type { UrlStatus } from "@urlnest/shared";

/** Displays a link's lifecycle state (`active`, `expired`, or `inactive`). */
export function StatusBadge({ status }: { status: UrlStatus }) {
  if (status === "active") {
    return (
      <span className="status-pill is-active">
        <CheckCircle2 size={13} aria-hidden="true" />
        <span>Active</span>
      </span>
    );
  }

  if (status === "expired") {
    return (
      <span className="status-pill is-expired">
        <Clock size={13} aria-hidden="true" />
        <span>Expired</span>
      </span>
    );
  }

  return (
    <span className="status-pill is-inactive">
      <PauseCircle size={13} aria-hidden="true" />
      <span>Inactive</span>
    </span>
  );
}
