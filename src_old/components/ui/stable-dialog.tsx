import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStableModal } from "@/hooks/useStableModal";

interface StableDialogProps {
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  preventCloseOnNavigation?: boolean;
}

const StableDialog: React.FC<StableDialogProps> = ({ 
  children, 
  open: controlledOpen, 
  onOpenChange,
  preventCloseOnNavigation = true 
}) => {
  const { isOpen, setIsOpen } = useStableModal(controlledOpen, {
    preventCloseOnNavigation
  });

  const actualOpen = controlledOpen !== undefined ? controlledOpen : isOpen;

  const handleOpenChange = React.useCallback((newOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(newOpen);
    } else {
      setIsOpen(newOpen);
    }
  }, [onOpenChange, setIsOpen]);

  return (
    <DialogPrimitive.Root open={actualOpen} onOpenChange={handleOpenChange}>
      {children}
    </DialogPrimitive.Root>
  );
};

const StableDialogTrigger = DialogPrimitive.Trigger;
const StableDialogPortal = DialogPrimitive.Portal;
const StableDialogClose = DialogPrimitive.Close;

const StableDialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
));
StableDialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const StableDialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <StableDialogPortal>
    <StableDialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className,
      )}
      onPointerDownOutside={(e) => {
        // Prevent closing on outside click during navigation
        e.preventDefault();
      }}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity data-[state=open]:bg-accent data-[state=open]:text-muted-foreground hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </StableDialogPortal>
));
StableDialogContent.displayName = DialogPrimitive.Content.displayName;

const StableDialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
);
StableDialogHeader.displayName = "StableDialogHeader";

const StableDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...props} />
);
StableDialogFooter.displayName = "StableDialogFooter";

const StableDialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
StableDialogTitle.displayName = DialogPrimitive.Title.displayName;

const StableDialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
StableDialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  StableDialog,
  StableDialogPortal,
  StableDialogOverlay,
  StableDialogClose,
  StableDialogTrigger,
  StableDialogContent,
  StableDialogHeader,
  StableDialogFooter,
  StableDialogTitle,
  StableDialogDescription,
};