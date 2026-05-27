import Modal from "@/components/modal/Modal";
import { useState, type Dispatch, type SetStateAction } from "react";
import { RiArrowLeftLine } from "react-icons/ri";
import Button from "@/components/ui/buttons/Button";
import NameInput from "@/components/ui/inputs/NameInput";
import LoadingSpinner from "@/components/ui/loaders/LoadingSpinner";

function SetNameModal({
  checkingForName,
  name,
  setName,
}: {
  checkingForName: boolean;
  name: string;
  setName: Dispatch<SetStateAction<string>>;
}) {
  const [isModalOpen, setIsModalOpen] = useState(true);

  return (
    <Modal openModal={isModalOpen} setOpenModal={setIsModalOpen}>
      {checkingForName ? (
        <LoadingSpinner textColor="white" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            localStorage.setItem("userName", name);
            setIsModalOpen(false);
          }}
          className="flex items-center justify-center gap-3 mx-3 my-5"
        >
          <NameInput userName={name} setUserName={setName} />
          <Button type="submit">
            <RiArrowLeftLine className="size-5 rotate-180" />
          </Button>
        </form>
      )}
    </Modal>
  );
}

export default SetNameModal;
