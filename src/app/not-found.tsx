import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-medium tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="text-sm text-muted-foreground">
          The page you are looking for does not exist.
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/">Back to About</Link>
      </Button>
    </div>
  );
}
