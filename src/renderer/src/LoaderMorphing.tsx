import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";

export interface LoaderMorphingProps extends Omit<HTMLMotionProps<"div">, "children"> {
  size?: number;
  color?: string;
  duration?: number;
}

export function LoaderMorphing({
  className,
  size = 40,
  color = "currentColor",
  duration = 2,
  ...props
}: LoaderMorphingProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      {...props}
      className={className}
      style={{
        ...props.style,
        width: size,
        height: size,
        backgroundColor: color,
      }}
      animate={shouldReduceMotion
        ? { borderRadius: "20%", rotate: 0, scale: 1 }
        : {
            borderRadius: ["20%", "50%", "20%", "50%", "20%"],
            rotate: [0, 90, 180, 270, 360],
            scale: [1, 1.2, 1, 1.2, 1],
          }}
      transition={shouldReduceMotion
        ? { duration: 0 }
        : { duration, ease: "easeInOut", repeat: Infinity }}
    />
  );
}

export default LoaderMorphing;
