import { motion } from "framer-motion";

const WaveformProcessing = () => {
  const bars = 32;

  return (
    <div className="flex items-center justify-center gap-[3px] h-10">
      {Array.from({ length: bars }).map((_, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-full bg-primary"
          animate={{
            height: [4, Math.random() * 28 + 4, 4],
          }}
          transition={{
            duration: 1.0 + Math.random() * 0.6,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.04,
          }}
          style={{ minHeight: 4 }}
        />
      ))}
    </div>
  );
};

export default WaveformProcessing;
