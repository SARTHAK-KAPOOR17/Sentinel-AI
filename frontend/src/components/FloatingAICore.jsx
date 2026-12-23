import { useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import * as THREE from 'three';

function coreTone(score) {
  if (score >= 85) return { color: '#fb7185', glow: 'rgba(251, 113, 133, 0.48)', label: 'critical' };
  if (score >= 60) return { color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.42)', label: 'elevated' };
  return { color: '#22d3ee', glow: 'rgba(34, 211, 238, 0.42)', label: 'stable' };
}

export default function FloatingAICore({ activeServer, threatScore = 0 }) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const tone = useMemo(() => coreTone(Number(threatScore || 0)), [threatScore]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 5.1);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const coreColor = new THREE.Color(tone.color);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 64, 64),
      new THREE.MeshPhysicalMaterial({
        color: coreColor,
        emissive: coreColor,
        emissiveIntensity: 0.58,
        roughness: 0.18,
        metalness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        transparent: true,
        opacity: 0.86
      })
    );
    scene.add(sphere);

    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xbff7ff, wireframe: true, transparent: true, opacity: 0.16 })
    );
    scene.add(wire);

    const rings = [0, 1, 2].map((index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.48 + index * 0.18, 0.012, 12, 160),
        new THREE.MeshBasicMaterial({ color: index === 1 ? 0xa78bfa : coreColor, transparent: true, opacity: 0.58 - index * 0.09 })
      );
      ring.rotation.x = Math.PI / (2.7 + index * 0.28);
      ring.rotation.y = index * 0.78;
      scene.add(ring);
      return ring;
    });

    const particleCount = 220;
    const positions = new Float32Array(particleCount * 3);
    for (let index = 0; index < particleCount; index += 1) {
      const radius = 1.76 + ((index * 17) % 35) / 100;
      const theta = index * 2.399963;
      const y = -0.98 + (index / particleCount) * 1.96;
      const radial = Math.sqrt(1 - y * y);
      positions[index * 3] = Math.cos(theta) * radial * radius;
      positions[index * 3 + 1] = y * radius;
      positions[index * 3 + 2] = Math.sin(theta) * radial * radius;
    }
    const particles = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)),
      new THREE.PointsMaterial({ color: 0xe0faff, size: 0.025, transparent: true, opacity: 0.62 })
    );
    scene.add(particles);

    scene.add(new THREE.AmbientLight(0x88ccff, 1.8));
    const keyLight = new THREE.PointLight(coreColor, 18, 8);
    keyLight.position.set(2, 2.3, 3);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xa78bfa, 10, 7);
    rimLight.position.set(-2.4, -1.5, 2.2);
    scene.add(rimLight);

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const size = Math.max(1, Math.min(rect.width, rect.height));
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / Math.max(rect.height, 1);
      camera.updateProjectionMatrix();
      sphere.scale.setScalar(size < 260 ? 0.86 : 1);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    let frame = 0;
    const animate = (time) => {
      const pulse = 1 + Math.sin(time * 0.0028) * 0.045 + Number(threatScore || 0) / 4200;
      sphere.scale.setScalar(pulse);
      sphere.rotation.y += 0.006;
      sphere.rotation.x += 0.002;
      wire.rotation.y -= 0.004;
      particles.rotation.y += 0.0025;
      particles.rotation.x = Math.sin(time * 0.0007) * 0.12;
      rings.forEach((ring, index) => {
        ring.rotation.z += (index % 2 === 0 ? 0.006 : -0.008) + Number(threatScore || 0) / 60000;
        ring.rotation.x += index === 1 ? 0.001 : 0;
      });
      renderer.render(scene, camera);
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      sphere.geometry.dispose();
      sphere.material.dispose();
      wire.geometry.dispose();
      wire.material.dispose();
      particles.geometry.dispose();
      particles.material.dispose();
      rings.forEach((ring) => {
        ring.geometry.dispose();
        ring.material.dispose();
      });
      renderer.dispose();
    };
  }, [threatScore, tone.color]);

  return (
    <motion.article
      className="surface ai-core-panel"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
      style={{ '--ai-core-glow': tone.glow }}
    >
      <div className="section-title compact">
        <div>
          <p className="eyebrow">Risk core</p>
          <h3>Current risk</h3>
        </div>
        <span className={`pill ${tone.label === 'critical' ? 'critical' : tone.label === 'elevated' ? 'warning' : 'healthy'}`}>
          {activeServer?.status === 'Offline' ? 'offline' : tone.label}
        </span>
      </div>
      <div ref={stageRef} className="ai-core-stage">
        <canvas ref={canvasRef} />
        <div className="ai-core-readout">
          <span>Risk score</span>
          <strong>{activeServer?.risk ?? '–'}</strong>
        </div>
      </div>
      <div className="ai-core-metrics">
        <div><span>Server</span><strong>{activeServer?.name || 'Awaiting telemetry'}</strong></div>
        <div><span>State</span><strong>{activeServer?.cause || 'Awaiting telemetry'}</strong></div>
      </div>
    </motion.article>
  );
}
