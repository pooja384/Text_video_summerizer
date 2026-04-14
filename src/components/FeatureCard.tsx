import { motion } from "framer-motion";
import { type LucideIcon } from "lucide-react";

interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  meta: string;
  index: number;
}

const FeatureCard = ({ icon: Icon, title, description, meta, index }: FeatureCardProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", duration: 0.4, bounce: 0, delay: 0.1 * index }}
      className="bg-card border border-border p-6 rounded-xl shadow-ceramic hover:border-primary transition-colors duration-200"
    >
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-md bg-secondary flex items-center justify-center border border-border">
          <Icon className="w-4 h-4 text-foreground" />
        </div>
        <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          {meta}
        </span>
      </div>
      <h3 className="font-display text-base font-medium tracking-tight text-foreground mb-2">
        {title}
      </h3>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
    </motion.div>
  );
};

export default FeatureCard;
