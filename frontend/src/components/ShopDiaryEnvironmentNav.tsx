import React, { useRef } from "react";
import { GsnRealisticIcon, type Gsn3DIconKey } from "./GsnRealisticIcon";
import { StableButton } from "./StableButton";

export type ShopDiaryEnvironmentIndex = 0 | 1 | 2;

type ShopDiaryEnvironmentNavProps = {
  activeIndex: ShopDiaryEnvironmentIndex;
  onChange: (index: ShopDiaryEnvironmentIndex) => void;
  onSwipe: (direction: -1 | 1) => void;
  ownerView?: boolean;
};

const ENVIRONMENTS: Array<{
  label: string;
  description: string;
  panelId: string;
  icon: Gsn3DIconKey;
}> = [
  {
    label: "Shop",
    description: "Products and services",
    panelId: "products-services",
    icon: "shopping-cart",
  },
  {
    label: "Spotlight",
    description: "What is being promoted",
    panelId: "public-shop-spotlight",
    icon: "spotlight-megaphone",
  },
  {
    label: "Vault",
    description: "Protected business space",
    panelId: "private-vault",
    icon: "vault-safe",
  },
];

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(
    target.closest("button, a, input, textarea, select, summary, video")
  );
}

export default function ShopDiaryEnvironmentNav({
  activeIndex,
  onChange,
  onSwipe,
  ownerView = false,
}: ShopDiaryEnvironmentNavProps) {
  const pointerStartRef = useRef<{ x: number; y: number; interactive: boolean } | null>(null);
  const swipeConsumedRef = useRef(false);

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse") return;
    pointerStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      interactive: isInteractiveTarget(event.target),
    };
    swipeConsumedRef.current = false;
  }

  function handlePointerUp(event: React.PointerEvent<HTMLElement>) {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.interactive) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    swipeConsumedRef.current = true;
    onSwipe(deltaX < 0 ? 1 : -1);
  }

  function handleClick(
    event: React.MouseEvent<HTMLButtonElement>,
    index: ShopDiaryEnvironmentIndex
  ) {
    if (swipeConsumedRef.current) {
      event.preventDefault();
      swipeConsumedRef.current = false;
      return;
    }
    onChange(index);
  }

  const labels = ownerView
    ? ["My Shop", "My Spotlight", "My Vault"]
    : ENVIRONMENTS.map((environment) => environment.label);

  return (
    <nav
      className="shop-diary-environment-nav"
      aria-label="Shop Diary sections"
      data-shop-diary-environment-nav="true"
      data-owner-shop-environment={ownerView ? "true" : undefined}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStartRef.current = null;
        swipeConsumedRef.current = false;
      }}
    >
      <div className="shop-diary-environment-tabs" role="tablist" aria-label="Business sections">
        {ENVIRONMENTS.map((environment, index) => {
          const typedIndex = index as ShopDiaryEnvironmentIndex;
          const selected = activeIndex === typedIndex;
          return (
            <StableButton
              key={environment.label}
              kind={selected ? "primary" : "secondary"}
              stableHeight={58}
              minWidth={0}
              debugId={`shop-gallery.environment.${environment.label.toLowerCase()}`}
              role="tab"
              aria-selected={selected}
              aria-controls={environment.panelId}
              tabIndex={selected ? 0 : -1}
              onClick={(event) => handleClick(event, typedIndex)}
              style={{
                width: "100%",
                minHeight: 58,
                borderRadius: 14,
                padding: "7px 8px",
                display: "grid",
                gap: 2,
                alignContent: "center",
                justifyItems: "center",
              }}
            >
              <GsnRealisticIcon
                name={environment.icon}
                size={22}
                decorative
                className="shop-diary-environment-icon"
              />
              <span>{labels[index]}</span>
              <small>{environment.description}</small>
            </StableButton>
          );
        })}
      </div>
      <div className="shop-diary-environment-status" aria-live="polite">
        {activeIndex + 1} of 3
      </div>
    </nav>
  );
}
