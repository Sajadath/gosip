import Button from "@/components/ui/buttons/Button";
import { motion } from "motion/react";
import { toast } from "react-toastify";

type CancelUploadButtonProps = {
  isUploading: boolean;
  cancelUpload: () => void;
};

const CancelUploadButton = ({
  isUploading,
  cancelUpload,
}: CancelUploadButtonProps) => {
  return (
    isUploading && (
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="absolute top-4 right-2"
      >
        <Button
          className="px-2! py-1! bg-warn text-primarry border-warn shadow-warn hover:bg-transparent! hover:text-warn!"
          onClick={(e) => {
            e.stopPropagation();
            cancelUpload();
            toast.info("Upload canceled");
          }}
        >
          Cancel
        </Button>
      </motion.div>
    )
  );
};

export default CancelUploadButton;
