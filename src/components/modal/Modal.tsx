"use client";
import { motion } from "motion/react";
import { Dispatch, ReactNode, SetStateAction } from "react";

interface ModalProps {
  children: ReactNode;
  openModal: boolean;
  setOpenModal: Dispatch<SetStateAction<boolean>>;
  closeOnBackgroundClick?: boolean;
}

function Modal({
  children,
  openModal,
  setOpenModal,
  closeOnBackgroundClick,
}: ModalProps) {
  if (!openModal) return null;
  return (
    <div
      onClick={() => {
        if (closeOnBackgroundClick) setOpenModal(false);
      }}
      className="fixed top-0 right-0 left-0  bottom-0  flex items-center justify-center backdrop-blur-lg z-999 "
    >
      <motion.div
        initial={{ opacity: 0, zoom: 2 }}
        animate={{ opacity: 1, zoom: 1 }}
        onClick={(e) => {
          e.stopPropagation();
        }}
        className="shadow-lg text-sm bg-neutral-900/60 border-neutral-700/70 border rounded-lg p-3 relative shadow-black "
      >
        {children}
      </motion.div>
    </div>
  );
}

export default Modal;
