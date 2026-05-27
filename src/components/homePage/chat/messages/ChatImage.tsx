"use client";

import Image from "next/image";
import { useState } from "react";
import BlurImage from "./BlurImage";
import FullscreenImage from "./FullScreenImage";

function ChatImage({
  fileName,
  imgSrc,
  imgAlt,
}: {
  fileName: string;
  imgSrc: string;
  imgAlt: string;
}) {
  const [hovered, setHovered] = useState(false);

  // controls actual image loading
  const [loaded, setLoaded] = useState(false);

  // fullscreen modal
  const [thisImageIsOpen, setIsThisImageOpen] = useState(false);

  return (
    <>
      <div className="overflow-hidden my-1 rounded-lg mx-auto cursor-pointer drop-shadow-md ">
        <div className="w-64 h-64 lg:w-75 lg:h-75 relative bg-neutral-900">
          {!loaded ? (
            <BlurImage
              hovered={hovered}
              setHovered={setHovered}
              setLoaded={setLoaded}
              imgAlt={imgAlt}
              imgSrc={imgSrc}
            />
          ) : (
            <div
              onClick={() => setIsThisImageOpen(true)}
              className="w-full h-full relative"
            >
              <Image
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                alt={imgAlt}
                src={imgSrc}
                fill
                className={`object-cover transition-transform duration-300 ${
                  hovered ? "scale-150" : ""
                }`}
              />
            </div>
          )}
        </div>
      </div>

      {thisImageIsOpen && loaded && (
        <FullscreenImage
          alt={imgAlt}
          open={thisImageIsOpen}
          onClose={() => setIsThisImageOpen(false)}
          src={imgSrc}
          fileName={fileName}
        />
      )}
    </>
  );
}

export default ChatImage;
