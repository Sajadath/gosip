"use client";
import Modal from "@/components/modal/Modal";
import Button from "@/components/ui/buttons/Button";
import LoadingSpinner from "@/components/ui/loaders/LoadingSpinner";

import { Dispatch, SetStateAction, useState } from "react";
import { RiCloseLine, RiDeleteBinLine } from "react-icons/ri";

function DeleteMessageButton({
  isDeletingTheText,
  setIsDeletingThisOne,
  handleDelete,
  itemId,
  isDeletingThisOne,
}: {
  isDeletingTheText: boolean;
  setIsDeletingThisOne: Dispatch<SetStateAction<boolean>>;
  handleDelete: (itemId: string) => void;
  itemId: string;
  isDeletingThisOne: boolean;
}) {
  const [openModal, setOpenModal] = useState(false);
  return (
    <>
      <button
        disabled={isDeletingTheText}
        onClick={() => {
          setOpenModal(true);
        }}
        className={` bg-transparent border-pm-background border-2  rounded-full p-2  cursor-pointer hover:scale-120 transition-all duration-300 text-primarry hover:text-warn`}
      >
        {isDeletingTheText && isDeletingThisOne ? (
          <LoadingSpinner textColor={"text-primarry"} />
        ) : (
          <div className="text-[10px] flex items-center justify-center gap-2">
            <RiDeleteBinLine className={`size-4 `} />
          </div>
        )}
      </button>

      <Modal
        closeOnBackgroundClick
        setOpenModal={setOpenModal}
        openModal={openModal}
      >
        <div className="max-w-70 flex flex-col gap-5 p-1">
          <p className="font-bold py-2 px-1">
            Are you sure you wanna delete this ?
          </p>

          <div className="flex grow items-center justify-end gap-4">
            <button
              className="font-bold"
              onClick={() => {
                setOpenModal(false);
              }}
            >
              Cancel
            </button>
            <Button
              onClick={async () => {
                setIsDeletingThisOne(true);
                await handleDelete(itemId);
                setOpenModal(false);
              }}
              className="text-warn border-warn shadow-warn hover:bg-warn "
            >
              {isDeletingTheText && isDeletingThisOne ? (
                <LoadingSpinner textColor={"text-primarry"} />
              ) : (
                <span>Yes</span>
              )}
            </Button>
          </div>
        </div>

        <Button
          onClick={() => {
            setOpenModal(false);
          }}
          className="rounded-full p-1! absolute top-0 right-0 translate-x-1/2 -translate-y-1/2 rotate-90"
        >
          <RiCloseLine className="size-4 " />
        </Button>
      </Modal>
    </>
  );
}

export default DeleteMessageButton;
