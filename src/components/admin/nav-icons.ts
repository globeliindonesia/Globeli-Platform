import type { ComponentType, SVGProps } from "react";
import {
  IBag,
  IBell,
  IBox,
  IChart,
  IChat,
  IGear,
  IHeart,
  IHome,
  IImage,
  IInbox,
  IKey,
  IPen,
  IShield,
  IStar,
  IUser,
  IUsers,
} from "@/components/portal/icons";
import type { NavIcon } from "./nav";

export const NAV_ICONS: Record<NavIcon, ComponentType<SVGProps<SVGSVGElement>>> = {
  home: IHome,
  chat: IChat,
  bell: IBell,
  users: IUsers,
  user: IUser,
  chart: IChart,
  bag: IBag,
  inbox: IInbox,
  heart: IHeart,
  star: IStar,
  pen: IPen,
  box: IBox,
  image: IImage,
  shield: IShield,
  key: IKey,
  gear: IGear,
};
