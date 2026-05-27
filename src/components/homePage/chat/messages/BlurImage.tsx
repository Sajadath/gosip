import ShinyButton from "@/components/ui/buttons/ShinnyButton";
import { motion } from "framer-motion";
import Image from "next/image";
import type { Dispatch, SetStateAction } from "react";

const BlurImage = ({
  imgAlt,
  imgSrc,
  hovered,
  setHovered,
  setLoaded,
}: {
  imgAlt: string;
  imgSrc: string;
  hovered: boolean;
  setHovered: Dispatch<SetStateAction<boolean>>;
  setLoaded: Dispatch<SetStateAction<boolean>>;
}) => {
  return (
    <div className="w-full h-full relative overflow-hidden group">
      <Image
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        alt={imgAlt}
        src={imgSrc}
        width={10}
        height={10}
        unoptimized={false}
        className={`object-cover w-full h-full absolute top-0 right-0 left-0 bottom-0 transition-transform duration-300 ${
          hovered ? "scale-150" : ""
        }`}
      />

      {/* BLUR LAYER with Tap to Load UI */}
      <div className="absolute top-0 left-0 right-0 bottom-0 bg-black/20 z-1 backdrop-blur-sm">
        <motion.div
          className="w-full h-full flex flex-col items-center justify-center cursor-pointer"
          onClick={() => setLoaded(true)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Pulsing Ring */}
          <motion.div
            className="relative flex items-center justify-center"
            animate={{
              scale: [1, 1.2, 1],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {/* Outer Ring */}
            <motion.div
              className="absolute w-20 h-20 rounded-full border-2 border-white/30"
              animate={{
                scale: [1, 1.5],
                opacity: [0.6, 0],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeOut",
              }}
            />

            {/* Inner Circle */}
            <motion.div
              className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center border border-white/40"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {/* Tap Icon */}
              <button className="group relative inline-flex items-center justify-center w-12.5 h-12.5 bg-primarry/10 text-primarry rounded-full shadow-lg transform scale-100 transition-transform duration-300 focus:outline-none focus:ring-4 focus:ring-blue-300">
                <svg
                  width="30px"
                  height="30px"
                  className="rotate-0 transition ease-out duration-300 scale-100 group-hover:-rotate-45 group-hover:scale-75"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g id="SVGRepo_bgCarrier" strokeWidth={0} />
                  <g
                    id="SVGRepo_tracerCarrier"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <g id="SVGRepo_iconCarrier">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M8 10C8 7.79086 9.79086 6 12 6C14.2091 6 16 7.79086 16 10V11H17C18.933 11 20.5 12.567 20.5 14.5C20.5 16.433 18.933 18 17 18H16.9C16.3477 18 15.9 18.4477 15.9 19C15.9 19.5523 16.3477 20 16.9 20H17C20.0376 20 22.5 17.5376 22.5 14.5C22.5 11.7793 20.5245 9.51997 17.9296 9.07824C17.4862 6.20213 15.0003 4 12 4C8.99974 4 6.51381 6.20213 6.07036 9.07824C3.47551 9.51997 1.5 11.7793 1.5 14.5C1.5 17.5376 3.96243 20 7 20H7.1C7.65228 20 8.1 19.5523 8.1 19C8.1 18.4477 7.65228 18 7.1 18H7C5.067 18 3.5 16.433 3.5 14.5C3.5 12.567 5.067 11 7 11H8V10ZM13 11C13 10.4477 12.5523 10 12 10C11.4477 10 11 10.4477 11 11V16.5858L9.70711 15.2929C9.31658 14.9024 8.68342 14.9024 8.29289 15.2929C7.90237 15.6834 7.90237 16.3166 8.29289 16.7071L11.2929 19.7071C11.6834 20.0976 12.3166 20.0976 12.7071 19.7071L15.7071 16.7071C16.0976 16.3166 16.0976 15.6834 15.7071 15.2929C15.3166 14.9024 14.6834 14.9024 14.2929 15.2929L13 16.5858V11Z"
                      fill="#FFFFFF"
                    />
                  </g>
                </svg>
              </button>
            </motion.div>
          </motion.div>

          {/* Text Content */}
          <ShinyButton className="mt-10">Tap to load</ShinyButton>
        </motion.div>
      </div>
    </div>
  );
};

export default BlurImage;
