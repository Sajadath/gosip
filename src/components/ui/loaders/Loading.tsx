import { motion } from "framer-motion";

const Loading = () => {
  return (
    <div className=" mx-auto px-2 py-12 flex items-center justify-center gap-3 ">
      {[0, 0.15, 0.3].map((delay, index) => (
        <motion.div
          key={index}
          animate={{ y: [0, -10, 0] }}
          transition={{
            duration: 0.6,
            ease: "easeInOut",
            repeat: Infinity,
            delay,
          }}
          className="w-3 h-3 rounded-full border border-primarry 
                     shadow-[0_0_10px_2px,inset_0_0_4px_2px] shadow-primarry "
        />
      ))}
    </div>
  );
};

export default Loading;
