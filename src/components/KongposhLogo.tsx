import React from "react";

export function CrocusMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 28V16"
        stroke="#1F1B18"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M16 22C12.5 21.5 10 18.5 10 14.5C10 11 12.5 8 16 6C19.5 8 22 11 22 14.5C22 18.5 19.5 21.5 16 22Z"
        stroke="#1F1B18"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path
        d="M16 17C14 14 11.5 12 9 12.5C8.5 16 11 20 16 22"
        stroke="#1F1B18"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 17C18 14 20.5 12 23 12.5C23.5 16 21 20 16 22"
        stroke="#1F1B18"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 15V7.5M16 15C15 12 13.5 10 12.5 8.5M16 15C17 12 18.5 10 19.5 8.5"
        stroke="#9E2A2B"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="16" cy="7" r="0.9" fill="#9E2A2B" />
      <circle cx="12.3" cy="8.2" r="0.85" fill="#9E2A2B" />
      <circle cx="19.7" cy="8.2" r="0.85" fill="#9E2A2B" />
    </svg>
  );
}

export function ArtisanStarEmblem() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M14 3L17 9.5L24 10.5L19 15.5L20.2 22.5L14 19.2L7.8 22.5L9 15.5L4 10.5L11 9.5L14 3Z"
        stroke="#B8860B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="2.5" stroke="#B8860B" strokeWidth="1.1" />
    </svg>
  );
}

export function LabFlaskEmblem() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M10 4H18M11.5 4V10.5L6.5 20.5C5.8 21.8 6.8 23.5 8.3 23.5H19.7C21.2 23.5 22.2 21.8 21.5 20.5L16.5 10.5V4"
        stroke="#B8860B"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M8.5 17.5H19.5" stroke="#B8860B" strokeWidth="1.1" />
    </svg>
  );
}

export function ShieldSealEmblem() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M14 3.5L22.5 7V13.5C22.5 18.8 18.8 22.8 14 24.5C9.2 22.8 5.5 18.8 5.5 13.5V7L14 3.5Z"
        stroke="#B8860B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 14L13 16.5L18 11.5"
        stroke="#B8860B"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
