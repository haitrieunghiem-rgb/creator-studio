import { useEffect, useRef } from "react";

export function useRafLoop(callback: ({ time }: { time: number }) => boolean) {
	const requestRef = useRef<number>(0);
	const previousTimeRef = useRef<number | null>(null);

	useEffect(() => {
		const loop = ({ time }: { time: number }) => {
			const deltaTime = previousTimeRef.current === null
				? 0
				: time - previousTimeRef.current;
			previousTimeRef.current = time;
			if (callback({ time: deltaTime })) {
				requestRef.current = requestAnimationFrame((time) => loop({ time }));
			}
		};

		previousTimeRef.current = null;
		requestRef.current = requestAnimationFrame((time) => loop({ time }));
		return () => cancelAnimationFrame(requestRef.current);
	}, [callback]);
}
