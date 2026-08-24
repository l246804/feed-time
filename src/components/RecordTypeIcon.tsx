import BedtimeIcon from "@mui/icons-material/Bedtime";
import ChildCareIcon from "@mui/icons-material/ChildCare";
import DescriptionIcon from "@mui/icons-material/Description";
import FavoriteIcon from "@mui/icons-material/Favorite";
import HotelIcon from "@mui/icons-material/Hotel";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import MedicationIcon from "@mui/icons-material/Medication";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import StarIcon from "@mui/icons-material/Star";
import ThermostatIcon from "@mui/icons-material/Thermostat";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import type { SvgIconProps } from "@mui/material/SvgIcon";

export const RECORD_TYPE_ICON_OPTIONS = [
  { value: "favorite", label: "爱心" },
  { value: "child-care", label: "照护" },
  { value: "local-drink", label: "饮品" },
  { value: "water-drop", label: "水滴" },
  { value: "inventory-2", label: "物品" },
  { value: "thermostat", label: "体温" },
  { value: "medication", label: "用药" },
  { value: "restaurant", label: "饮食" },
  { value: "bedtime", label: "睡眠" },
  { value: "star", label: "星星" },
] as const;

export type RecordTypeIconName = (typeof RECORD_TYPE_ICON_OPTIONS)[number]["value"];

export default function RecordTypeIcon({ icon, ...props }: SvgIconProps & { icon?: string }) {
  switch (icon) {
    case "heart":
    case "favorite":
      return <FavoriteIcon {...props} />;
    case "baby":
    case "child-care":
      return <ChildCareIcon {...props} />;
    case "milk":
    case "local-drink":
      return <WaterDropIcon {...props} />;
    case "glass-water":
    case "water-drop":
      return <WaterDropIcon {...props} />;
    case "package":
    case "inventory-2":
      return <Inventory2Icon {...props} />;
    case "thermometer":
    case "thermostat":
      return <ThermostatIcon {...props} />;
    case "pill":
    case "medication":
      return <MedicationIcon {...props} />;
    case "bedtime":
      return <BedtimeIcon {...props} />;
    case "restaurant":
      return <RestaurantIcon {...props} />;
    case "sparkles":
    case "star":
      return <StarIcon {...props} />;
    case "hotel":
      return <HotelIcon {...props} />;
    default:
      return <DescriptionIcon {...props} />;
  }
}
