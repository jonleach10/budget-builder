import { SearchX } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { MessageScreen } from "@/components/message-screen";
import { Button } from "@/components/ui/button";
import { HOME_PATH } from "@/features/auth/routeFor";

/** An address that isn't a screen, beside the sidebar. It isn't a crash, so nothing is reported. */
export default function PageNotFound() {
  return (
    <MessageScreen
      icon={SearchX}
      title="Page Not Found"
      text="There's no page at this address. Check the address, or go to the Overview.">
      <Button asChild className="h-11 md:h-9">
        <IntentLink href={HOME_PATH}>Go to Overview</IntentLink>
      </Button>
    </MessageScreen>
  );
}
