/** A player's shirt: plain, in a club's colours, or half and half when two links differ. */
import { useId } from "react";
import { shirtName, type Kit } from "./kits";

const BODY = "M38 8L12 20L0 52L23 60L28 48V116H92V48L97 60L120 52L108 20L82 8Q60 24 38 8Z";

export interface ShirtSide {
  kit: Kit;
  /** Undefined when it isn't known for sure: then the shirt shows only the name. */
  no?: number;
}

/** `sides` is one club, or two for a player whose links are at different clubs. */
export function Shirt({ name, sides }: { name: string; sides: ShirtSide[] }) {
  const id = useId();
  const [a, b] = sides as [ShirtSide, ShirtSide?];
  const back = shirtName(name);
  const split = b && (a.no !== undefined || b.no !== undefined) && a.no !== b.no;
  const print = ({ kit, no }: ShirtSide, right: boolean) => (
    <g
      fill={kit.text}
      // On stripes the writing needs an edge to stay readable.
      stroke={kit.stripe ? kit.main : "none"}
      strokeWidth={kit.stripe ? 5 : 0}
      paintOrder="stroke"
      strokeLinejoin="round"
      textAnchor="middle"
      fontWeight="700"
    >
      <text x="60" y="41" fontSize={back.length > 8 ? 9.5 : 11} strokeWidth={kit.stripe ? 2 : 0}>
        {back}
      </text>
      {no !== undefined && (
        <text x={split ? (right ? 77 : 43) : 60} y={split ? 84 : 92} fontSize={split ? 27 : 50}>
          {no}
        </text>
      )}
    </g>
  );
  const cloth = ({ kit }: ShirtSide) => (
    <>
      <path d={BODY} fill={kit.main} />
      {kit.stripe && (
        <path
          d="M25 0H37V120H25ZM49 0H61V120H49ZM73 0H85V120H73ZM0 0H20V62H0ZM100 0H120V62H100Z"
          fill={kit.stripe}
        />
      )}
    </>
  );
  return (
    <svg className="shirt" viewBox="0 0 120 120" aria-hidden="true">
      <clipPath id={`${id}b`}>
        <path d={BODY} />
      </clipPath>
      <clipPath id={`${id}l`}>
        <path d="M-10 0H60V130H-10Z" />
      </clipPath>
      <clipPath id={`${id}r`}>
        <path d="M60 0H130V130H60Z" />
      </clipPath>
      <path d={BODY} fill="#0005" transform="translate(4 6)" />
      <g clipPath={`url(#${id}b)`}>
        {cloth(a)}
        {b && <g clipPath={`url(#${id}r)`}>{cloth(b)}</g>}
        <path d="M80 0H120V120H74Q86 60 80 0Z" fill="#0002" />
        <path d="M28 48V80M92 48V80" stroke="#0003" strokeWidth="2" />
      </g>
      <path d="M38 8Q60 24 82 8" fill="none" stroke={a.kit.text} strokeWidth="4" />
      {b ? (
        <>
          <g clipPath={`url(#${id}l)`}>{print(a, false)}</g>
          <g clipPath={`url(#${id}r)`}>{print(b, true)}</g>
        </>
      ) : (
        print(a, false)
      )}
    </svg>
  );
}
