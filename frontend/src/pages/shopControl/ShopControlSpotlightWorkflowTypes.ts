import type {
  CSSProperties,
  Dispatch,
  ReactNode,
  SetStateAction,
  SyntheticEvent,
} from "react";
import type { Location, NavigateFunction } from "react-router-dom";
import type { GsnIconName } from "../../components/GsnLegacyIcon";
import type { MarketplaceVideoSoundOptions } from "../../lib/api";

export type ShopControlNoticeTone = "success" | "error" | "info";
export type ShopControlSpotlightPriorityMode = "free" | "paid";
export type ShopControlSpotlightFlowStep = "setup" | "upload" | "preview";
export type ShopControlSpotlightMediaChoice = "image" | "video" | "both";

export type ShopControlSpotlightStepBadge = {
  key: ShopControlSpotlightFlowStep;
  label: string;
};

export type ShopControlSpotlightShop = {
  id: number;
  clan_id?: number | null;
  owner_user_id?: number | null;
  gmfn_id?: string | null;
  owner_gmfn_id?: string | null;
  name?: string | null;
  description?: string | null;
  whatsapp_number?: string | null;
  telegram_handle?: string | null;
  image_url?: string | null;
  marketplace_name?: string | null;
  is_active?: boolean;
  created_at?: string | null;
  shop_product_slots_free?: number | null;
  shop_product_slots_extra?: number | null;
  shop_product_slots_total?: number | null;
};

export type ShopControlSpotlightBroadcast = {
  id: number;
  shop_id?: number | null;
  message?: string | null;
  body?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  source_product_image_url?: string | null;
  source_product_video_url?: string | null;
  priority_mode?: string | null;
  visibility_scope?: string | null;
  spotlight_campaign_id?: number | null;
  serving_status?: string | null;
  campaign_serving_status?: string | null;
  content_version?: number | null;
  source_product_id?: number | null;
  activated_at?: string | null;
  authorized_expires_at?: string | null;
  remaining_seconds?: number | null;
  lifecycle_writers_enabled?: boolean | null;
  expires_at?: string | null;
  created_at?: string | null;
  source_shop_name?: string | null;
  source_clan_name?: string | null;
  source_product_title?: string | null;
  source_product_description?: string | null;
  source_product_price?: string | number | null;
  source_product_currency?: string | null;
  source_product_category?: string | null;
  rotation_weight?: number | string | null;
};

export type ShopControlSpotlightFeedback = {
  tone: ShopControlNoticeTone;
  text: string;
} | null;

export type ShopControlSpotlightRoutes = {
  freeSpotlight: string;
  publicShopSpotlightPreview: string;
  publicShopReel: string;
  publicShopReelSocialPreview: string;
  shopGallery: string;
  subscriptionSpotlight: string;
};

export type ShopControlSpotlightLearningSignal = {
  diagnosisCode: string;
  confidence: "low" | "medium" | "high";
  observation: string;
  interpretation: string;
  possibleExplanations: string[];
  actions: string[];
  recheckPoint: string;
};

export type ShopControlSpotlightWorkflowProps = {
  isCompact: boolean;
  pageCard: (bg?: string) => CSSProperties;
  spotlightLaneIcon: GsnIconName;
  sectionLabel: () => CSSProperties;
  spotlightPortalTitle: string;
  helperText: () => CSSProperties;
  spotlightPortalSubtitle: string;
  spotlightStepBadges: ShopControlSpotlightStepBadge[];
  spotlightFlowStep: ShopControlSpotlightFlowStep;
  badge: (primary?: boolean) => CSSProperties;
  communityName: string;
  spotlightFeatureOff: boolean;
  noticeCard: (tone: ShopControlNoticeTone) => CSSProperties;
  spotlightFeatureOffText: string;
  marketplaceShopsFeatureOff: boolean;
  shop: ShopControlSpotlightShop | null;
  marketplaceShopsFeatureOffText: string;
  currentActiveSpotlight: ShopControlSpotlightBroadcast | null;
  firstTruthy: (...values: unknown[]) => string;
  spotlightPublishFeedback: ShopControlSpotlightFeedback;
  spotlightMediaFeedback: ShopControlSpotlightFeedback;
  innerCard: (bg?: string) => CSSProperties;
  labelWithIcon: (
    name: GsnIconName,
    label: ReactNode,
    color?: string
  ) => ReactNode;
  shopName: string;
  setShopName: Dispatch<SetStateAction<string>>;
  inputStyle: () => CSSProperties;
  whatsApp: string;
  setWhatsApp: Dispatch<SetStateAction<string>>;
  telegramHandle: string;
  setTelegramHandle: Dispatch<SetStateAction<string>>;
  shopDescription: string;
  setShopDescription: Dispatch<SetStateAction<string>>;
  textAreaStyle: () => CSSProperties;
  controlGrid: (isCompact: boolean, minWidth?: number) => CSSProperties;
  ensureSpotlightShopRecord: () => Promise<ShopControlSpotlightShop | null>;
  creatingSpotlightShop: boolean;
  collapseSpotlightTools: (event?: SyntheticEvent<HTMLElement>) => void;
  controlIconTile: (
    name: GsnIconName,
    active?: boolean,
    size?: number
  ) => ReactNode;
  spotlightPriorityMode: ShopControlSpotlightPriorityMode;
  setSpotlightPriorityMode: Dispatch<SetStateAction<ShopControlSpotlightPriorityMode>>;
  navigate: NavigateFunction;
  routes: ShopControlSpotlightRoutes;
  location: Location;
  spotlightMediaChoice: ShopControlSpotlightMediaChoice;
  setSpotlightMediaChoice: Dispatch<SetStateAction<ShopControlSpotlightMediaChoice>>;
  inlineIcon: (name: GsnIconName, color?: string, size?: number) => ReactNode;
  spotlightProductName: string;
  setSpotlightProductName: Dispatch<SetStateAction<string>>;
  products: Array<{
    id: number;
    name?: string | null;
    description?: string | null;
    price?: string | null;
    currency?: string | null;
    image_url?: string | null;
    video_url?: string | null;
    is_active?: boolean;
    visibility_mode?: string | null;
  }>;
  spotlightSelectedProductId: number | null;
  onSpotlightProductSelected: (productId: number | null) => void;
  openSpotlightProductCreation: () => void;
  spotlightCorrectionProductId: number | null;
  setSpotlightCorrectionProductId: Dispatch<SetStateAction<number | null>>;
  spotlightPriceNote: string;
  setSpotlightPriceNote: Dispatch<SetStateAction<string>>;
  spotlightMessage: string;
  setSpotlightMessage: Dispatch<SetStateAction<string>>;
  spotlightLearningSignal?: ShopControlSpotlightLearningSignal | null;
  preparingSpotlightImage: boolean;
  creatingSpotlight: boolean;
  showNotice: (tone: ShopControlNoticeTone, text: string) => void;
  spotlightImageInputKey: number;
  handleSpotlightImagePicked: (file: File | null) => Promise<void>;
  spotlightImageFile: File | null;
  spotlightHasImage: boolean;
  formatFileSize: (bytes: number) => string;
  preparingSpotlightVideo: boolean;
  spotlightVideoInputKey: number;
  handleSpotlightVideoPicked: (file: File | null) => Promise<void>;
  spotlightVideoFile: File | null;
  spotlightVideoSound: MarketplaceVideoSoundOptions | null;
  setSpotlightVideoSound: Dispatch<SetStateAction<MarketplaceVideoSoundOptions | null>>;
  shopReelPictureSound: MarketplaceVideoSoundOptions | null;
  setShopReelPictureSound: Dispatch<SetStateAction<MarketplaceVideoSoundOptions | null>>;
  spotlightHasVideo: boolean;
  spotlightVideoDurationSeconds: number | null;
  spotlightNaturalFinishEnabled: boolean;
  setSpotlightNaturalFinishEnabled: Dispatch<SetStateAction<boolean>>;
  spotlightNaturalFinishSeconds: 5 | 10;
  setSpotlightNaturalFinishSeconds: Dispatch<SetStateAction<5 | 10>>;
  spotlightFinishedVideoUrl: string;
  shopReelVideoUrl: string;
  clearPreparedShopReel: () => void;
  preparingShopReelFromImage: boolean;
  prepareShopReelFromImage: () => Promise<string | null>;
  setSpotlightFinishedVideoUrl: Dispatch<SetStateAction<string>>;
  preparingSpotlightFinish: boolean;
  prepareSpotlightNaturalFinish: () => Promise<string | null>;
  spotlightCanContinueToPreview: boolean;
  setSpotlightFlowStep: Dispatch<SetStateAction<ShopControlSpotlightFlowStep>>;
  spotlightImagePreviewUrl: string;
  spotlightVideoPreviewUrl: string;
  spotlightPilotMaxVideoSeconds: number;
  spotlightPreviewMessage: string;
  spotlightPreviewHasPicture: boolean;
  spotlightPreviewHasVideo: boolean;
  handleCreateSpotlight: () => Promise<void>;
  takingDownSpotlight: boolean;
  handleCorrectCurrentSpotlight: () => Promise<void>;
  handleTakeDownCurrentSpotlight: () => Promise<void>;
  shopActionsLocked: boolean;
};
