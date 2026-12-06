/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree, ThreeElements } from '@react-three/fiber';
import { MapControls, Environment, SoftShadows, Float, Outlines, OrthographicCamera, Html } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { Grid, BuildingType, WeatherType, AgeTechId, LandmarkId, TileData } from '../types';
import { GRID_SIZE, BUILDINGS } from '../constants';
import { useLanguage } from '../services/i18n';
import type { RemoteCursorState } from '../services/multiplayer';

// Fix for TypeScript not recognizing R3F elements in JSX
declare global {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}

// --- Constants & Helpers ---
const WORLD_OFFSET = GRID_SIZE / 2 - 0.5;
const gridToWorld = (x: number, y: number) => [x - WORLD_OFFSET, 0, y - WORLD_OFFSET] as [number, number, number];

// Deterministic random based on coordinates
const getHash = (x: number, y: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
const getRandomRange = (min: number, max: number) => Math.random() * (max - min) + min;

// Shared Geometries
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
const coneGeo = new THREE.ConeGeometry(1, 1, 4);
const sphereGeo = new THREE.SphereGeometry(1, 8, 8);

// --- 1. Advanced Procedural Buildings ---

// FIX: Wrap component in React.memo to ensure TypeScript recognizes it as a component that accepts a 'key' prop.
const WindowBlock = React.memo(({ position, scale }: { position: [number, number, number], scale: [number, number, number] }) => (
  <mesh geometry={boxGeo} position={position} scale={scale}>
    <meshStandardMaterial color="#bfdbfe" emissive="#bfdbfe" emissiveIntensity={0.2} roughness={0.1} metalness={0.8} />
  </mesh>
));

const SmokeStack = ({ position }: { position: [number, number, number] }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.children.forEach((child, i) => {
        const cloud = child as THREE.Mesh;
        cloud.position.y += 0.01 + i * 0.005;
        cloud.scale.addScalar(0.005);
        
        const material = cloud.material as THREE.MeshStandardMaterial;
        if (material) {
          material.opacity -= 0.005;
          if (cloud.position.y > 1.5) {
            cloud.position.y = 0;
            cloud.scale.setScalar(0.1 + Math.random() * 0.1);
            material.opacity = 0.6;
          }
        }
      });
    }
  });

  return (
    <group position={position}>
      <mesh geometry={cylinderGeo} castShadow receiveShadow position={[0, 0.5, 0]} scale={[0.2, 1, 0.2]}>
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <group ref={ref} position={[0, 1, 0]}>
        {[0, 1, 2].map(i => (
          <mesh key={i} geometry={sphereGeo} position={[Math.random()*0.1, i*0.4, Math.random()*0.1]} scale={0.2}>
            <meshStandardMaterial color="#d1d5db" transparent opacity={0.6} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
};

interface BuildingMeshProps {
  type: BuildingType;
  baseColor: string;
  x: number;
  y: number;
  cityLevel?: number;
  opacity?: number;
  transparent?: boolean;
}

const ProceduralBuilding = React.memo(({ type, baseColor, x, y, cityLevel = 1, opacity = 1, transparent = false }: BuildingMeshProps) => {
  const hash = getHash(x, y);
  const variant = Math.floor(hash * 100); // 0-99
  const rotation = Math.floor(hash * 4) * (Math.PI / 2);
  
  // Color variation + subtle Age vibrancy
  const color = useMemo(() => {
    const c = new THREE.Color(baseColor);
    c.offsetHSL(hash * 0.1 - 0.05, cityLevel >= 3 ? 0.06 : 0, hash * 0.2 - 0.1);
    return c;
  }, [baseColor, hash, cityLevel]);

  const mainMat = useMemo(() => new THREE.MeshStandardMaterial({ color, flatShading: true, opacity, transparent, roughness: 0.8 }), [color, opacity, transparent]);
  const accentMat = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), flatShading: true, opacity, transparent }), [color, opacity, transparent]);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.5).offsetHSL(0,0,-0.1), flatShading: true, opacity, transparent }), [color, opacity, transparent]);
  const goldTrimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.5, roughness: 0.35, opacity, transparent }), [opacity, transparent]);

  const commonProps = { castShadow: true, receiveShadow: true };

  // Buildings are built assuming y=0 is ground level within their group
  // Adjust vertical position to sit on top of ground tile (approx -0.3)
  const yOffset = -0.3;
  const ageHeightScale = cityLevel >= 4 ? 1.28 : cityLevel === 3 ? 1.16 : cityLevel === 2 ? 1.07 : 1;

  return (
    <group rotation={[0, rotation, 0]} position={[0, yOffset, 0]} scale={[1, type === BuildingType.Park ? 1 : ageHeightScale, 1]}>
      {(() => {
        switch (type) {
          case BuildingType.Residential:
            if (variant < 33) {
              // Cozy Cottage
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.3, 0]} scale={[0.7, 0.6, 0.6]} />
                  <mesh {...commonProps} material={roofMat} geometry={coneGeo} position={[0, 0.75, 0]} scale={[0.6, 0.4, 0.6]} rotation={[0, Math.PI/4, 0]} />
                  <WindowBlock position={[0.2, 0.3, 0.31]} scale={[0.15, 0.2, 0.05]} />
                  <WindowBlock position={[-0.2, 0.3, 0.31]} scale={[0.15, 0.2, 0.05]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0, 0.1, 0.32]} scale={[0.15, 0.2, 0.05]} />
                </>
              );
            } else if (variant < 66) {
              // Modern Boxy
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.1, 0.35, 0]} scale={[0.6, 0.7, 0.8]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0.25, 0.25, 0.1]} scale={[0.4, 0.5, 0.6]} />
                  <WindowBlock position={[-0.1, 0.5, 0.41]} scale={[0.4, 0.2, 0.05]} />
                </>
              );
            } else {
              // Townhouse
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.5, 0]} scale={[0.5, 1, 0.6]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[0, 1.05, 0]} scale={[0.55, 0.1, 0.65]} />
                  <WindowBlock position={[0, 0.7, 0.31]} scale={[0.3, 0.2, 0.05]} />
                  <WindowBlock position={[0, 0.3, 0.31]} scale={[0.3, 0.2, 0.05]} />
                </>
              );
            }

          case BuildingType.Commercial:
            if (variant < 40) {
              // High-rise
              const height = 1.5 + hash * 1.5;
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, height/2, 0]} scale={[0.7, height, 0.7]} />
                  {Array.from({ length: Math.floor(height * 3) }).map((_, i) => (
                    <WindowBlock key={i} position={[0, 0.2 + i * 0.3, 0]} scale={[0.72, 0.15, 0.72]} />
                  ))}
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0, height + 0.1, 0]} scale={[0.5, 0.2, 0.5]} />
                </>
              );
            } else if (variant < 70) {
              // Shop
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.4, 0]} scale={[0.9, 0.8, 0.8]} />
                  <WindowBlock position={[0, 0.3, 0.41]} scale={[0.8, 0.4, 0.05]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({ color: hash > 0.5 ? '#ef4444' : '#3b82f6' })} geometry={boxGeo} position={[0, 0.55, 0.5]} scale={[0.9, 0.1, 0.2]} rotation={[Math.PI/6, 0, 0]} />
                </>
              );
            } else {
              // Corner store
               return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.2, 0.5, -0.2]} scale={[0.5, 1, 0.5]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0.1, 0.3, 0.1]} scale={[0.7, 0.6, 0.7]} />
                  <WindowBlock position={[0.1, 0.3, 0.46]} scale={[0.6, 0.3, 0.05]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({color: '#9ca3af'})} geometry={boxGeo} position={[0.2, 0.65, 0.2]} scale={[0.2, 0.1, 0.2]} />
                </>
               )
            }

          case BuildingType.Industrial:
            if (variant < 50) {
              // Factory
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.4, 0]} scale={[0.9, 0.8, 0.8]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[-0.2, 0.9, 0]} scale={[0.4, 0.2, 0.8]} rotation={[0,0,Math.PI/4]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[0.2, 0.9, 0]} scale={[0.4, 0.2, 0.8]} rotation={[0,0,Math.PI/4]} />
                  <SmokeStack position={[0.3, 0.4, 0.3]} />
                </>
              );
            } else {
              // Warehouse
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.2, 0.3, 0]} scale={[0.5, 0.6, 0.9]} />
                  <mesh {...commonProps} material={accentMat} geometry={cylinderGeo} position={[0.25, 0.4, -0.2]} scale={[0.2, 0.8, 0.2]} />
                  <mesh {...commonProps} material={accentMat} geometry={cylinderGeo} position={[0.25, 0.4, 0.25]} scale={[0.2, 0.8, 0.2]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({color: '#6b7280'})} geometry={boxGeo} position={[0.25, 0.7, 0]} scale={[0.05, 0.05, 0.5]} />
                </>
              );
            }

          case BuildingType.Park:
            const treeCount = 1 + Math.floor(hash * 3);
            const positions = [[-0.2, -0.2], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2]];
            
            return (
              <group position={[0, -yOffset - 0.29, 0]}> {/* Adjust park base to sit exactly on top of ground tile */}
                <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
                    <planeGeometry args={[0.9, 0.9]} />
                    <meshStandardMaterial color="#86efac" />
                </mesh>
                
                {variant < 30 && (
                    <group position={[0,0.05,0]}>
                        <mesh material={new THREE.MeshStandardMaterial({color: '#cbd5e1'})} geometry={cylinderGeo} scale={[0.4, 0.1, 0.4]} castShadow receiveShadow />
                        <mesh material={new THREE.MeshStandardMaterial({color: '#3b82f6', roughness: 0.1})} geometry={cylinderGeo} position={[0, 0.06, 0]} scale={[0.3, 0.05, 0.3]} />
                    </group>
                )}

                {Array.from({length: treeCount}).map((_, i) => {
                    const pos = positions[i % positions.length];
                    const scale = 0.5 + getHash(x+i, y-i) * 0.5;
                    const treeColor = new THREE.Color("#166534").offsetHSL(0, 0, getHash(x,y+i)*0.2);
                    return (
                    <group key={i} position={[pos[0], 0, pos[1]]} scale={scale} rotation={[0, getHash(i,x)*Math.PI, 0]}>
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: '#78350f' })} geometry={cylinderGeo} position={[0, 0.15, 0]} scale={[0.1, 0.3, 0.1]} />
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: treeColor, flatShading: true })} geometry={coneGeo} position={[0, 0.4, 0]} scale={[0.4, 0.5, 0.4]} />
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: treeColor, flatShading: true })} geometry={coneGeo} position={[0, 0.65, 0]} scale={[0.3, 0.4, 0.3]} />
                    </group>
                    )
                })}
              </group>
            );
          case BuildingType.Defense:
            return (
              <group>
                {/* Keep base */}
                <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.35, 0]} scale={[0.78, 0.7, 0.78]} />
                {/* Corner turrets (grow into castle battlements in Age 3+) */}
                {[[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]].map(([tx, tz], idx) => (
                  <mesh
                    key={idx}
                    {...commonProps}
                    material={accentMat}
                    geometry={cylinderGeo}
                    position={[tx, cityLevel >= 3 ? 0.6 : 0.5, tz]}
                    scale={[0.14, cityLevel >= 3 ? 1.2 : 1.0, 0.14]}
                  />
                ))}
                {/* Central watchtower */}
                <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[0, 0.95, 0]} scale={[0.38, 0.55, 0.38]} />
                {cityLevel >= 3 && (
                  <mesh {...commonProps} material={goldTrimMat} geometry={coneGeo} position={[0, 1.38, 0]} scale={[0.28, 0.32, 0.28]} rotation={[0, Math.PI / 4, 0]} />
                )}
                {/* Beacon */}
                <mesh geometry={sphereGeo} position={[0, cityLevel >= 3 ? 1.62 : 1.32, 0]} scale={0.14}>
                  <meshStandardMaterial color={cityLevel >= 4 ? '#fbbf24' : '#38bdf8'} emissive={cityLevel >= 4 ? '#fbbf24' : '#38bdf8'} emissiveIntensity={0.85} roughness={0.2} />
                </mesh>
              </group>
            );
          case BuildingType.Road:
             return null;
          default:
            return null;
        }
      })()}
      {cityLevel >= 3 && type !== BuildingType.Park && type !== BuildingType.Road && type !== BuildingType.Defense && (
        <mesh material={goldTrimMat} geometry={boxGeo} position={[0, 0.04, 0]} scale={[0.88, 0.05, 0.88]} />
      )}
      {cityLevel >= 4 && (type === BuildingType.Commercial || type === BuildingType.Residential) && (
        <mesh material={goldTrimMat} geometry={coneGeo} position={[0, type === BuildingType.Commercial ? 1.75 : 1.18, 0]} scale={[0.12, 0.28, 0.12]} />
      )}
    </group>
  );
});

const RockyObstacle = React.memo(({ x, y }: { x: number; y: number }) => {
  const hash = getHash(x, y);
  const rot = hash * Math.PI * 2;
  return (
    <group position={[0, -0.3, 0]} rotation={[0, rot, 0]}>
      <mesh castShadow receiveShadow geometry={coneGeo} position={[-0.1, 0.28, 0.05]} scale={[0.42, 0.56, 0.38]} rotation={[0.1, 0.4, -0.1]}>
        <meshStandardMaterial color="#64748b" flatShading roughness={0.95} />
      </mesh>
      <mesh castShadow receiveShadow geometry={coneGeo} position={[0.2, 0.18, -0.12]} scale={[0.28, 0.36, 0.28]} rotation={[-0.1, 1.2, 0.15]}>
        <meshStandardMaterial color="#475569" flatShading roughness={0.95} />
      </mesh>
      <mesh castShadow receiveShadow geometry={boxGeo} position={[0.02, 0.1, 0.22]} scale={[0.24, 0.2, 0.2]} rotation={[0.2, 0.5, 0]}>
        <meshStandardMaterial color="#94a3b8" flatShading roughness={0.9} />
      </mesh>
    </group>
  );
});

// --- 2. Dynamic Systems (Traffic, Citizens, Environment) ---

const carColors = ['#ef4444', '#3b82f6', '#eab308', '#ffffff', '#1f2937', '#f97316'];

const TrafficSystem = ({ grid, extraLandTiles = [] }: { grid: Grid; extraLandTiles?: TileData[] }) => {
  const roadTiles = useMemo(() => {
    const roads: {x: number, y: number}[] = [];
    grid.forEach(row => row.forEach(tile => {
      if (tile.buildingType === BuildingType.Road) roads.push({x: tile.x, y: tile.y});
    }));
    extraLandTiles.forEach(tile => {
      if (tile.buildingType === BuildingType.Road) roads.push({x: tile.x, y: tile.y});
    });
    return roads;
  }, [grid, extraLandTiles]);

  const carCount = Math.min(roadTiles.length, 30);
  const carsRef = useRef<THREE.InstancedMesh>(null);
  const carsState = useRef<Float32Array>(new Float32Array(0)); 
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => new Float32Array(0), []);

  useEffect(() => {
    if (roadTiles.length < 2) return;
    carsState.current = new Float32Array(carCount * 6);
    const newColors = new Float32Array(carCount * 3);

    for (let i = 0; i < carCount; i++) {
      const startNode = roadTiles[Math.floor(Math.random() * roadTiles.length)];
      carsState.current[i*6 + 0] = startNode.x;
      carsState.current[i*6 + 1] = startNode.y;
      carsState.current[i*6 + 2] = startNode.x;
      carsState.current[i*6 + 3] = startNode.y;
      carsState.current[i*6 + 4] = 1; // force pick new target
      carsState.current[i*6 + 5] = getRandomRange(0.01, 0.03); // speed

      const color = new THREE.Color(carColors[Math.floor(Math.random() * carColors.length)]);
      newColors[i*3] = color.r; newColors[i*3+1] = color.g; newColors[i*3+2] = color.b;
    }

    if (carsRef.current) {
        carsRef.current.instanceColor = new THREE.InstancedBufferAttribute(newColors, 3);
    }
  }, [roadTiles, carCount]);

  useFrame(() => {
    if (!carsRef.current || roadTiles.length < 2 || carsState.current.length === 0) return;

    for (let i = 0; i < carCount; i++) {
      const idx = i * 6;
      let curX = carsState.current[idx];
      let curY = carsState.current[idx+1];
      let tarX = carsState.current[idx+2];
      let tarY = carsState.current[idx+3];
      let progress = carsState.current[idx+4];
      const speed = carsState.current[idx+5];

      progress += speed;

      if (progress >= 1) {
        curX = tarX;
        curY = tarY;
        progress = 0;
        
        const neighbors = roadTiles.filter(t => 
          (Math.abs(t.x - curX) === 1 && t.y === curY) || 
          (Math.abs(t.y - curY) === 1 && t.x === curX)
        );

        if (neighbors.length > 0) {
            // Simple pathfinding: avoid going back immediately
            const valid = neighbors.length > 1 
                ? neighbors.filter(n => Math.abs(n.x - carsState.current[idx]) > 0.1 || Math.abs(n.y - carsState.current[idx+1]) > 0.1)
                : neighbors;
            
            const next = valid.length > 0 
                ? valid[Math.floor(Math.random() * valid.length)]
                : neighbors[0];
            
            tarX = next.x;
            tarY = next.y;
        } else {
            const rnd = roadTiles[Math.floor(Math.random() * roadTiles.length)];
            curX = rnd.x; curY = rnd.y; tarX = rnd.x; tarY = rnd.y;
        }
      }

      carsState.current[idx] = curX;
      carsState.current[idx+1] = curY;
      carsState.current[idx+2] = tarX;
      carsState.current[idx+3] = tarY;
      carsState.current[idx+4] = progress;

      // Interpolate position
      const gx = MathUtils.lerp(curX, tarX, progress);
      const gy = MathUtils.lerp(curY, tarY, progress);

      // Determine driving side offset
      const dx = tarX - curX;
      const dy = tarY - curY;
      const angle = Math.atan2(dy, dx);
      
      // Offset to right side relative to movement
      const offsetAmt = 0.15;
      // Normals: (-dy, dx)
      const len = Math.sqrt(dx*dx + dy*dy) || 1;
      const offX = (-dy/len) * offsetAmt;
      const offY = (dx/len) * offsetAmt;

      const [wx, _, wz] = gridToWorld(gx + offX, gy + offY);

      // Road surface is approx -0.3. Car height 0.15.
      dummy.position.set(wx, -0.3 + 0.075, wz);
      dummy.rotation.set(0, -angle, 0);
      // Car dimensions (Length(X), Height(Y), Width(Z) assuming 0 rotation aligns with X)
      dummy.scale.set(0.5, 0.15, 0.3); 
      
      dummy.updateMatrix();
      carsRef.current.setMatrixAt(i, dummy.matrix);
    }
    carsRef.current.instanceMatrix.needsUpdate = true;
  });

  if (roadTiles.length < 2) return null;

  return (
    <instancedMesh ref={carsRef} args={[boxGeo, undefined, carCount]} castShadow>
      <meshStandardMaterial roughness={0.5} metalness={0.3} />
    </instancedMesh>
  );
};

const clothesColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#ffffff'];

const PopulationSystem = ({
  population,
  grid,
  extraLandTiles = [],
}: {
  population: number;
  grid: Grid;
  extraLandTiles?: TileData[];
}) => {
    const agentCount = Math.min(Math.floor(population / 2), 300); 
    const meshRef = useRef<THREE.InstancedMesh>(null);
    
    // Find tiles where people can walk (Roads, Parks, empty ground)
    const walkableTiles = useMemo(() => {
        const tiles: {x: number, y: number}[] = [];
        grid.forEach(row => row.forEach(tile => {
          if (tile.buildingType === BuildingType.Road || tile.buildingType === BuildingType.Park || tile.buildingType === BuildingType.None) {
            tiles.push({x: tile.x, y: tile.y});
          }
        }));
        extraLandTiles.forEach(tile => {
          if (tile.buildingType === BuildingType.Road || tile.buildingType === BuildingType.Park || tile.buildingType === BuildingType.None) {
            tiles.push({x: tile.x, y: tile.y});
          }
        });
        return tiles;
    }, [grid, extraLandTiles]);
    
    const agentsState = useRef<Float32Array>(new Float32Array(0));
    const dummy = useMemo(() => new THREE.Object3D(), []);
    
    useEffect(() => {
        if (agentCount === 0 || walkableTiles.length === 0) return;
        agentsState.current = new Float32Array(agentCount * 6);
        const newColors = new Float32Array(agentCount * 3);

        for(let i=0; i<agentCount; i++) {
            const t = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
            // Spawn with random offset in tile
            const x = t.x + getRandomRange(-0.4, 0.4);
            const y = t.y + getRandomRange(-0.4, 0.4);

            agentsState.current[i*6+0] = x;
            agentsState.current[i*6+1] = y;
            
            // Initial target
            const tt = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
            agentsState.current[i*6+2] = tt.x + getRandomRange(-0.4, 0.4);
            agentsState.current[i*6+3] = tt.y + getRandomRange(-0.4, 0.4);
            
            agentsState.current[i*6+4] = getRandomRange(0.005, 0.015); // speed
            agentsState.current[i*6+5] = Math.random() * Math.PI * 2; // anim

            const c = new THREE.Color(clothesColors[Math.floor(Math.random() * clothesColors.length)]);
            newColors[i*3] = c.r; newColors[i*3+1] = c.g; newColors[i*3+2] = c.b;
        }

        if (meshRef.current) {
            meshRef.current.instanceColor = new THREE.InstancedBufferAttribute(newColors, 3);
        }
    }, [agentCount, walkableTiles]);

    useFrame((state) => {
        if (!meshRef.current || agentCount === 0 || agentsState.current.length === 0) return;
        const time = state.clock.elapsedTime;

        for(let i=0; i<agentCount; i++) {
            const idx = i*6;
            let x = agentsState.current[idx];
            let y = agentsState.current[idx+1];
            let tx = agentsState.current[idx+2];
            let ty = agentsState.current[idx+3];
            const speed = agentsState.current[idx+4];
            const animOffset = agentsState.current[idx+5];

            const dx = tx - x;
            const dy = ty - y;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist < 0.1) {
                // Pick new random target from walkable
                if (walkableTiles.length > 0) {
                    const tt = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
                    tx = tt.x + getRandomRange(-0.4, 0.4);
                    ty = tt.y + getRandomRange(-0.4, 0.4);
                    agentsState.current[idx+2] = tx;
                    agentsState.current[idx+3] = ty;
                }
            } else {
                x += (dx/dist) * speed;
                y += (dy/dist) * speed;
                agentsState.current[idx] = x;
                agentsState.current[idx+1] = y;
            }

            const [wx, _, wz] = gridToWorld(x, y);

            // Walking bounce
            const bounce = Math.abs(Math.sin(time * 10 + animOffset)) * 0.03;

            // Person dimensions
            const height = 0.2;
            const width = 0.08;
            // Ground level approx -0.3 to -0.4
            const groundY = -0.35; 

            dummy.position.set(wx, groundY + height/2 + bounce, wz);
            dummy.rotation.set(0, -Math.atan2(dy, dx), 0);
            dummy.scale.set(width, height, width);
            
            dummy.updateMatrix();
            meshRef.current.setMatrixAt(i, dummy.matrix);
        }
        meshRef.current.instanceMatrix.needsUpdate = true;
    });

    if (agentCount === 0) return null;

    return (
        <instancedMesh ref={meshRef} args={[boxGeo, undefined, agentCount]} castShadow>
            <meshStandardMaterial roughness={0.8} />
        </instancedMesh>
    )
};

// Clouds & Birds
const Cloud = ({
  position,
  scale,
  speed,
  color = 'white',
  centerX = 0,
}: {
  position: [number, number, number];
  scale: number;
  speed: number;
  color?: string;
  centerX?: number;
}) => {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current) {
      group.current.position.x += speed * delta;
      if (group.current.position.x > centerX + GRID_SIZE * 1.8) {
        group.current.position.x = centerX - GRID_SIZE * 1.8;
      }
    }
  });

  const bubbles = useMemo(
    () =>
      Array.from({ length: 5 + Math.random() * 5 }).map(() => ({
        pos: [getRandomRange(-1, 1), getRandomRange(-0.5, 0.5), getRandomRange(-1, 1)] as [
          number,
          number,
          number,
        ],
        scale: getRandomRange(0.5, 1.2),
      })),
    []
  );

  return (
    <group ref={group} position={position} scale={scale}>
      {bubbles.map((b, i) => (
        <mesh key={i} geometry={sphereGeo} position={b.pos} scale={b.scale} castShadow>
          <meshStandardMaterial color={color} flatShading opacity={0.9} transparent />
        </mesh>
      ))}
    </group>
  );
};

const Bird = ({ position, speed, offset }: { position: [number, number, number], speed: number, offset: number }) => {
    const ref = useRef<THREE.Group>(null);
    useFrame((state) => {
        if(ref.current) {
            const time = state.clock.elapsedTime + offset;
            ref.current.position.x = position[0] + Math.sin(time * speed) * GRID_SIZE;
            ref.current.position.z = position[1] + Math.cos(time * speed) * GRID_SIZE/2;
            ref.current.rotation.y = -time * speed + Math.PI;
            ref.current.scale.y = 1 + Math.sin(time * 15) * 0.3;
        }
    });

    return (
        <group ref={ref} position={[position[0], position[2], position[1]]}>
            <mesh geometry={boxGeo} scale={[0.2, 0.05, 0.05]} position={[0.1,0,0]} rotation={[0, Math.PI/4, 0]}><meshBasicMaterial color="#333" /></mesh>
            <mesh geometry={boxGeo} scale={[0.2, 0.05, 0.05]} position={[-0.1,0,0]} rotation={[0, -Math.PI/4, 0]}><meshBasicMaterial color="#333" /></mesh>
        </group>
    )
}

// Age-of-Empires style city perimeter upgrades + Commissioned Civic Landmarks (1,000+ Pop)
const CityAgeUpgrades = React.memo(({
  cityLevel,
  researchedTechs,
  landmarks = [],
  hasExtraLand = false,
}: {
  cityLevel: number;
  researchedTechs: AgeTechId[];
  landmarks?: LandmarkId[];
  hasExtraLand?: boolean;
}) => {
  const halfSpan = GRID_SIZE / 2 + 0.35; // 7.85: just outside playable 15x15 tiles
  const corners: Array<[number, number]> = [
    [-halfSpan, -halfSpan],
    [halfSpan, -halfSpan],
    [-halfSpan, halfSpan],
    [halfSpan, halfSpan],
  ];
  const hasWonder = cityLevel >= 5 || researchedTechs.includes('imperial_monument');

  return (
    <group raycast={() => null}>
      {/* Level 1+: Founding Harbor Outpost Pier */}
      <group position={[0, -0.35, -8.8]}>
        <mesh geometry={boxGeo} position={[0, 0, 0]} scale={[2.2, 0.16, 2.0]} receiveShadow castShadow>
          <meshStandardMaterial color="#78350f" flatShading roughness={0.9} />
        </mesh>
        <mesh geometry={cylinderGeo} position={[-0.95, 0.28, -0.8]} scale={[0.08, 0.55, 0.08]} castShadow>
          <meshStandardMaterial color="#451a03" flatShading />
        </mesh>
        <mesh geometry={cylinderGeo} position={[0.95, 0.28, -0.8]} scale={[0.08, 0.55, 0.08]} castShadow>
          <meshStandardMaterial color="#451a03" flatShading />
        </mesh>
        <mesh geometry={sphereGeo} position={[-0.95, 0.62, -0.8]} scale={0.11}>
          <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.9} />
        </mesh>
        <mesh geometry={sphereGeo} position={[0.95, 0.62, -0.8]} scale={0.11}>
          <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.9} />
        </mesh>
        {/* Level 2+: Trade Harbor Cargo Crates & Dock Extension */}
        {cityLevel >= 2 && (
          <>
            <mesh geometry={boxGeo} position={[0, 0.02, -1.3]} scale={[1.6, 0.14, 1.4]} receiveShadow castShadow>
              <meshStandardMaterial color="#92400e" flatShading />
            </mesh>
            <mesh geometry={boxGeo} position={[-0.45, 0.24, -1.15]} scale={[0.35, 0.3, 0.35]} castShadow>
              <meshStandardMaterial color="#d97706" flatShading />
            </mesh>
            <mesh geometry={boxGeo} position={[0.45, 0.22, -1.35]} scale={[0.3, 0.26, 0.3]} castShadow>
              <meshStandardMaterial color="#0284c7" flatShading />
            </mesh>
          </>
        )}
      </group>

      {/* Level 2+: Corner Palisades upgrading to Imperial Stone Bastion Towers at Level 3+ */}
      {cityLevel >= 2 &&
        corners.map(([cx, cz], idx) => (
          <group key={`bastion-${idx}`} position={[cx, -0.28, cz]}>
            <mesh
              geometry={cityLevel >= 3 ? cylinderGeo : boxGeo}
              position={[0, cityLevel >= 3 ? 0.55 : 0.32, 0]}
              scale={cityLevel >= 3 ? [0.42, 1.1, 0.42] : [0.48, 0.64, 0.48]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={cityLevel >= 3 ? '#64748b' : '#78350f'}
                flatShading
                roughness={0.85}
              />
            </mesh>
            <mesh
              geometry={coneGeo}
              position={[0, cityLevel >= 3 ? 1.25 : 0.78, 0]}
              scale={cityLevel >= 3 ? [0.46, 0.42, 0.46] : [0.42, 0.35, 0.42]}
              castShadow
            >
              <meshStandardMaterial color={cityLevel >= 4 ? '#f59e0b' : '#1d4ed8'} flatShading />
            </mesh>
            {cityLevel >= 3 && (
              <mesh geometry={sphereGeo} position={[0, 1.54, 0]} scale={0.11}>
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.85} />
              </mesh>
            )}
          </group>
        ))}

      {/* Level 3+: Imperial Stone Perimeter Rampart Walls along outer edges */}
      {cityLevel >= 3 && (
        <group>
          <mesh geometry={boxGeo} position={[0, -0.02, -halfSpan]} scale={[GRID_SIZE + 0.3, 0.55, 0.32]} castShadow receiveShadow>
            <meshStandardMaterial color="#94a3b8" flatShading roughness={0.9} />
          </mesh>
          <mesh geometry={boxGeo} position={[-halfSpan, -0.02, 0]} scale={[0.32, 0.55, GRID_SIZE + 0.3]} castShadow receiveShadow>
            <meshStandardMaterial color="#94a3b8" flatShading roughness={0.9} />
          </mesh>
          {hasExtraLand ? (
            <>
              <mesh geometry={boxGeo} position={[halfSpan, -0.02, -5.2]} scale={[0.26, 0.42, 5.1]} castShadow receiveShadow>
                <meshStandardMaterial color="#64748b" flatShading roughness={0.9} />
              </mesh>
              <mesh geometry={boxGeo} position={[halfSpan, -0.02, 5.2]} scale={[0.26, 0.42, 5.1]} castShadow receiveShadow>
                <meshStandardMaterial color="#64748b" flatShading roughness={0.9} />
              </mesh>
              <mesh geometry={boxGeo} position={[halfSpan, 0.28, -2.55]} scale={[0.36, 0.9, 0.36]} castShadow>
                <meshStandardMaterial color="#cbd5e1" flatShading />
              </mesh>
              <mesh geometry={boxGeo} position={[halfSpan, 0.28, 2.55]} scale={[0.36, 0.9, 0.36]} castShadow>
                <meshStandardMaterial color="#cbd5e1" flatShading />
              </mesh>
            </>
          ) : (
            <mesh geometry={boxGeo} position={[halfSpan, -0.02, 0]} scale={[0.26, 0.42, GRID_SIZE + 0.3]} castShadow receiveShadow>
              <meshStandardMaterial color="#64748b" flatShading roughness={0.9} />
            </mesh>
          )}
          <mesh geometry={boxGeo} position={[0, -0.02, halfSpan]} scale={[GRID_SIZE + 0.3, 0.42, 0.26]} castShadow receiveShadow>
            <meshStandardMaterial color="#64748b" flatShading roughness={0.9} />
          </mesh>
        </group>
      )}

      {/* Level 4+: Guild Clocktower Monument */}
      {cityLevel >= 4 && (
        <group position={[-4.5, -0.28, -8.55]}>
          <mesh geometry={boxGeo} position={[0, 0.15, 0]} scale={[1.35, 0.3, 1.35]} castShadow receiveShadow>
            <meshStandardMaterial color="#cbd5e1" flatShading />
          </mesh>
          <mesh geometry={boxGeo} position={[0, 1.05, 0]} scale={[0.72, 1.6, 0.72]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
          <mesh geometry={coneGeo} position={[0, 2.15, 0]} scale={[0.62, 0.7, 0.62]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <meshStandardMaterial color="#0284c7" flatShading />
          </mesh>
          <mesh geometry={sphereGeo} position={[0, 1.45, 0.38]} scale={0.16}>
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.8} />
          </mesh>
        </group>
      )}

      {/* Level 5+ or Sovereign Civic Wonder Tech: Golden Wonder Spire */}
      {hasWonder && (
        <group position={[4.5, -0.28, -8.55]}>
          <mesh geometry={cylinderGeo} position={[0, 0.18, 0]} scale={[0.85, 0.36, 0.85]} castShadow receiveShadow>
            <meshStandardMaterial color="#f8fafc" flatShading />
          </mesh>
          <mesh geometry={cylinderGeo} position={[0, 1.15, 0]} scale={[0.42, 1.75, 0.42]} castShadow>
            <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.3} />
          </mesh>
          <mesh geometry={coneGeo} position={[0, 2.45, 0]} scale={[0.52, 0.9, 0.52]} castShadow>
            <meshStandardMaterial color="#f59e0b" metalness={0.65} roughness={0.25} />
          </mesh>
          <mesh geometry={sphereGeo} position={[0, 3.05, 0]} scale={0.2}>
            <meshStandardMaterial color="#fde047" emissive="#fef08a" emissiveIntensity={1.1} />
          </mesh>
        </group>
      )}

      {/* Commissioned Civic Landmarks (Unlocked at 1,000+ Population) */}
      {landmarks.includes('grand_conservatory') && (
        <group position={[-4.8, -0.3, 8.75]}>
          <mesh geometry={boxGeo} position={[0, 0.15, 0]} scale={[1.8, 0.3, 1.5]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
          <mesh geometry={sphereGeo} position={[0, 0.72, 0]} scale={[0.72, 0.58, 0.62]} castShadow>
            <meshStandardMaterial color="#6ee7b7" emissive="#10b981" emissiveIntensity={0.35} roughness={0.15} metalness={0.2} transparent opacity={0.88} />
          </mesh>
          <mesh geometry={coneGeo} position={[0, 1.38, 0]} scale={[0.25, 0.35, 0.25]} castShadow>
            <meshStandardMaterial color="#34d399" flatShading />
          </mesh>
        </group>
      )}

      {landmarks.includes('triumphal_arch') && (
        <group position={[2.2, -0.3, -8.65]}>
          <mesh geometry={boxGeo} position={[-0.45, 0.7, 0]} scale={[0.38, 1.4, 0.45]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
          <mesh geometry={boxGeo} position={[0.45, 0.7, 0]} scale={[0.38, 1.4, 0.45]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
          <mesh geometry={boxGeo} position={[0, 1.48, 0]} scale={[1.4, 0.32, 0.52]} castShadow receiveShadow>
            <meshStandardMaterial color="#cbd5e1" flatShading />
          </mesh>
          <mesh geometry={boxGeo} position={[0, 1.72, 0]} scale={[0.85, 0.18, 0.35]} castShadow>
            <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      )}

      {landmarks.includes('royal_observatory') && (
        <group position={[-8.85, -0.3, -2.5]}>
          <mesh geometry={cylinderGeo} position={[0, 0.65, 0]} scale={[0.68, 1.3, 0.68]} castShadow receiveShadow>
            <meshStandardMaterial color="#f1f5f9" flatShading />
          </mesh>
          <mesh geometry={sphereGeo} position={[0, 1.35, 0]} scale={[0.65, 0.55, 0.65]} castShadow>
            <meshStandardMaterial color="#1e40af" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh geometry={cylinderGeo} position={[0.38, 1.55, 0.2]} rotation={[0, 0, -Math.PI / 3]} scale={[0.12, 0.85, 0.12]} castShadow>
            <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.25} />
          </mesh>
        </group>
      )}

      {landmarks.includes('imperial_amphitheater') && (
        <group position={[4.5, -0.3, 8.85]}>
          <mesh geometry={cylinderGeo} position={[0, 0.18, 0]} scale={[1.35, 0.36, 1.1]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
          <mesh geometry={cylinderGeo} position={[0, 0.45, 0]} scale={[1.15, 0.25, 0.92]} castShadow receiveShadow>
            <meshStandardMaterial color="#cbd5e1" flatShading />
          </mesh>
          <mesh geometry={cylinderGeo} position={[0, 0.42, 0]} scale={[0.72, 0.3, 0.56]}>
            <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={0.45} />
          </mesh>
        </group>
      )}
    </group>
  );
});

const EnvironmentEffects = ({ weather }: { weather: WeatherType }) => {
  const cloudColor = useMemo(() => {
    switch (weather) {
      case WeatherType.Rainy:
        return '#9ca3af';
      case WeatherType.Snowy:
        return '#e5e7eb';
      case WeatherType.Stormy:
        return '#4b5563';
      case WeatherType.Sunny:
      default:
        return '#ffffff';
    }
  }, [weather]);

  const waterSpan = GRID_SIZE * 5;

  return (
    <group raycast={() => null}>
      {/* Clouds */}
      <Cloud position={[-12, 8, 4]} scale={1.5} speed={0.3} color={cloudColor} centerX={0} />
      <Cloud position={[5, 9, -8]} scale={1.2} speed={0.5} color={cloudColor} centerX={0} />
      <Cloud position={[15, 7, 10]} scale={1.8} speed={0.2} color={cloudColor} centerX={0} />

      {/* Birds - only fly in clear/gentle weather */}
      {weather !== WeatherType.Stormy && weather !== WeatherType.Snowy && (
        <group position={[0, 0, 0]} scale={0.8}>
          <Bird position={[0, 0, 10]} speed={0.6} offset={0} />
          <Bird position={[0, 0, 10]} speed={0.6} offset={1.2} />
          <Bird position={[0, 0, 10]} speed={0.6} offset={2.5} />
        </group>
      )}

      {/* Surrounding Ocean */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]} receiveShadow>
        <planeGeometry args={[waterSpan, waterSpan]} />
        <meshStandardMaterial
          color={weather === WeatherType.Stormy ? '#1e3a8a' : weather === WeatherType.Rainy ? '#2563eb' : '#3b82f6'}
          roughness={weather === WeatherType.Stormy ? 0.6 : weather === WeatherType.Rainy ? 0.35 : 0.1}
          metalness={0.5}
          opacity={0.8}
          transparent
        />
      </mesh>
    </group>
  );
};

// Stormy lightning flashes
const StormyLightning = ({ active }: { active: boolean }) => {
  const [intensity, setIntensity] = useState(0);
  const nextFlash = useRef(0);

  useFrame((state) => {
    if (!active) {
      if (intensity !== 0) setIntensity(0);
      return;
    }

    const time = state.clock.getElapsedTime();
    if (time > nextFlash.current) {
      // Trigger a dramatic double flash
      setIntensity(2.5);
      setTimeout(() => setIntensity(0), 80);
      setTimeout(() => setIntensity(2.0), 180);
      setTimeout(() => setIntensity(0), 300);
      
      // Schedule next flash in 8 to 16 seconds
      nextFlash.current = time + 8 + Math.random() * 8;
    }
  });

  if (!active || intensity === 0) return null;

  return <ambientLight intensity={intensity} color="#ffffff" />;
};

// Weather particle system (Rain & Snow) anchored around active view center
const WeatherParticles = ({
  weather,
  centerX,
  centerZ,
}: {
  weather: WeatherType;
  centerX: number;
  centerZ: number;
}) => {
  const pointsRef = useRef<THREE.Points>(null);

  const particleCount = useMemo(() => {
    switch (weather) {
      case WeatherType.Stormy:
        return 800;
      case WeatherType.Rainy:
        return 500;
      case WeatherType.Snowy:
        return 450;
      default:
        return 0;
    }
  }, [weather]);

  const [positions, velocities] = useMemo(() => {
    const pos = new Float32Array(800 * 3);
    const vel = new Float32Array(800);
    for (let i = 0; i < 800; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = Math.random() * 15;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
      vel[i] = Math.random() * 0.12 + 0.08;
    }
    return [pos, vel];
  }, []);

  useFrame((state, delta) => {
    if (!pointsRef.current || particleCount === 0) return;
    const geo = pointsRef.current.geometry;
    const positionsAttr = geo.attributes.position as THREE.BufferAttribute;

    const frameScale = Math.min(delta * 60, 2.0);

    for (let i = 0; i < particleCount; i++) {
      let y = positionsAttr.getY(i);
      let x = positionsAttr.getX(i);
      let z = positionsAttr.getZ(i);

      const speed =
        velocities[i] *
        (weather === WeatherType.Stormy ? 1.8 : weather === WeatherType.Snowy ? 0.3 : 1.1) *
        frameScale;
      y -= speed;

      if (weather === WeatherType.Stormy) {
        x -= 0.1 * frameScale;
      } else if (weather === WeatherType.Snowy) {
        x += Math.sin(state.clock.elapsedTime + i) * 0.015 * frameScale;
      }

      if (y < -0.5) {
        y = 15;
        x = (Math.random() - 0.5) * 40;
        z = (Math.random() - 0.5) * 40;
      }

      positionsAttr.setX(i, x);
      positionsAttr.setY(i, y);
      positionsAttr.setZ(i, z);
    }
    positionsAttr.needsUpdate = true;
  });

  if (particleCount === 0) return null;

  const isSnow = weather === WeatherType.Snowy;
  const color = isSnow ? '#ffffff' : '#a5f3fc';
  const size = isSnow ? 0.18 : 0.09;

  return (
    <group position={[centerX, 0, centerZ]} raycast={() => null}>
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color={color}
          size={size}
          transparent
          opacity={isSnow ? 0.85 : 0.65}
          sizeAttenuation
          depthWrite={false}
        />
      </points>
    </group>
  );
};


// --- 3. Main Map Component ---

const sharedLineMaterial = new THREE.MeshStandardMaterial({ color: '#fbbf24' });
const sharedLineGeo = new THREE.PlaneGeometry(0.1, 0.5);
const sharedJunctionGeo = new THREE.PlaneGeometry(0.12, 0.12);

const hasRoadAt = (grid: Grid, extraLandTiles: TileData[], x: number, y: number): boolean => {
  if (y >= 0 && y < grid.length && x >= 0 && x < (grid[y]?.length ?? 0)) {
    return grid[y][x].buildingType === BuildingType.Road;
  }
  return extraLandTiles.some((t) => t.x === x && t.y === y && t.buildingType === BuildingType.Road);
};

const RoadMarkings = React.memo(({
  x,
  y,
  grid,
  extraLandTiles = [],
  yOffset,
}: {
  x: number;
  y: number;
  grid: Grid;
  extraLandTiles?: TileData[];
  yOffset: number;
}) => {
  const hasUp = hasRoadAt(grid, extraLandTiles, x, y - 1);
  const hasDown = hasRoadAt(grid, extraLandTiles, x, y + 1);
  const hasLeft = hasRoadAt(grid, extraLandTiles, x - 1, y);
  const hasRight = hasRoadAt(grid, extraLandTiles, x + 1, y);

  const connections = [hasUp, hasDown, hasLeft, hasRight].filter(Boolean).length;

  if (connections === 0) {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, yOffset, 0]} geometry={sharedLineGeo} material={sharedLineMaterial} />
    );
  }

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, yOffset, 0]}>
      {(hasUp || hasDown) && (hasLeft || hasRight) && (
        <mesh position={[0, 0, 0.005]} geometry={sharedJunctionGeo} material={sharedLineMaterial} />
      )}
      {hasUp && <mesh position={[0, 0.25, 0]} geometry={sharedLineGeo} material={sharedLineMaterial} />}
      {hasDown && <mesh position={[0, -0.25, 0]} geometry={sharedLineGeo} material={sharedLineMaterial} />}
      {hasLeft && <mesh position={[-0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} geometry={sharedLineGeo} material={sharedLineMaterial} />}
      {hasRight && <mesh position={[0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} geometry={sharedLineGeo} material={sharedLineMaterial} />}
    </group>
  );
});

interface GroundTileProps {
  type: BuildingType;
  x: number;
  y: number;
  grid: Grid;
  extraLandTiles?: TileData[];
  isAnnexed?: boolean;
  onHover: (x: number, y: number) => void;
  onLeave: () => void;
  onClick: (x: number, y: number) => void;
}

const GroundTile = React.memo(({ type, x, y, grid, extraLandTiles = [], isAnnexed = false, onHover, onLeave, onClick }: GroundTileProps) => {
  const [wx, _, wz] = gridToWorld(x, y);

  let color = '#10b981';
  let topY = -0.3;
  let thickness = 0.5;

  if (type === BuildingType.None) {
    const noise = getHash(x, y);
    color = isAnnexed
      ? noise > 0.5 ? '#22c55e' : '#4ade80'
      : noise > 0.7 ? '#059669' : noise > 0.3 ? '#10b981' : '#34d399';
    topY = -0.3 - noise * 0.1;
  } else if (type === BuildingType.Road) {
    color = '#374151';
    topY = -0.29;
  } else {
    color = '#d1d5db';
    topY = -0.28;
  }

  const centerY = topY - thickness / 2;

  return (
    <mesh
      position={[wx, centerY, wz]}
      receiveShadow
      castShadow
      onPointerEnter={(e) => {
        e.stopPropagation();
        if (e.pointerType !== 'touch') onHover(x, y);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        if (e.pointerType !== 'touch') onLeave();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta <= 8) onClick(x, y);
      }}
    >
      <boxGeometry args={[1, thickness, 1]} />
      <meshStandardMaterial color={color} flatShading roughness={1} />
      {type === BuildingType.Road && (
        <RoadMarkings
          x={x}
          y={y}
          grid={grid}
          extraLandTiles={extraLandTiles}
          yOffset={thickness / 2 + 0.001}
        />
      )}
    </mesh>
  );
});

const Cursor = ({ x, y, color }: { x: number; y: number; color: string }) => {
  const [wx, _, wz] = gridToWorld(x, y);
  return (
    <mesh position={[wx, -0.25, wz]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color={color} transparent opacity={0.4} side={THREE.DoubleSide} depthTest={false} />
      <Outlines thickness={0.05} color="white" />
    </mesh>
  );
};

const RemoteCursor = ({ x, y, color, name }: { x: number; y: number; color: string; name: string }) => {
  const [wx, _, wz] = gridToWorld(x, y);
  return (
    <group position={[wx, -0.22, wz]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color={color} transparent opacity={0.42} side={THREE.DoubleSide} depthTest={false} />
        <Outlines thickness={0.05} color={color} />
      </mesh>
      <Html position={[0, 1.1, 0]} center style={{ pointerEvents: 'none' }}>
        <div
          className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white whitespace-nowrap shadow-lg border"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            borderColor: color,
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1"
            style={{ backgroundColor: color }}
          />
          {name}
        </div>
      </Html>
    </group>
  );
};

interface IsoMapProps {
  grid: Grid;
  extraLandTiles?: TileData[];
  cityLevel: number;
  researchedTechs?: AgeTechId[];
  landmarks?: LandmarkId[];
  onTileClick: (x: number, y: number) => void;
  onTileHoverChange?: (coords: { x: number; y: number } | null) => void;
  remoteCursors?: RemoteCursorState[];
  hoveredTool: BuildingType;
  population: number;
  weather: WeatherType;
}

class EnvErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const IsoMap: React.FC<IsoMapProps> = ({
  grid,
  extraLandTiles = [],
  cityLevel,
  researchedTechs = [],
  landmarks = [],
  onTileClick,
  onTileHoverChange,
  remoteCursors = [],
  hoveredTool,
  population,
  weather,
}) => {
  const { t } = useLanguage();
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const handleHover = useCallback(
    (x: number, y: number) => {
      setHoveredTile({ x, y });
      onTileHoverChange?.({ x, y });
    },
    [onTileHoverChange]
  );

  const handleLeave = useCallback(() => {
    setHoveredTile(null);
    onTileHoverChange?.(null);
  }, [onTileHoverChange]);

  // Weather-specific lighting parameters
  const { ambientColor, ambientIntensity, dirColor, dirIntensity } = useMemo(() => {
    switch (weather) {
      case WeatherType.Rainy:
        return {
          ambientColor: '#8ca6cf',
          ambientIntensity: 0.45,
          dirColor: '#9ab1cf',
          dirIntensity: 1.1,
        };
      case WeatherType.Snowy:
        return {
          ambientColor: '#d0e0ff',
          ambientIntensity: 0.55,
          dirColor: '#f0f8ff',
          dirIntensity: 1.4,
        };
      case WeatherType.Stormy:
        return {
          ambientColor: '#304055',
          ambientIntensity: 0.3,
          dirColor: '#405570',
          dirIntensity: 0.6,
        };
      case WeatherType.Sunny:
      default:
        return {
          ambientColor: '#cceeff',
          ambientIntensity: 0.6,
          dirColor: '#fffbeb',
          dirIntensity: 2.2,
        };
    }
  }, [weather]);

  // Preview Logic (supports both 15x15 city grid and purchased extra land tiles)
  const hoveredData = hoveredTile
    ? grid[hoveredTile.y]?.[hoveredTile.x] ??
      extraLandTiles.find((t) => t.x === hoveredTile.x && t.y === hoveredTile.y) ??
      null
    : null;
  const showPreview =
    hoveredTile &&
    hoveredData?.buildingType === BuildingType.None &&
    !hoveredData?.blocked &&
    hoveredTool !== BuildingType.None;
  const previewColor = showPreview ? BUILDINGS[hoveredTool].color : 'white';
  const isBulldoze = hoveredTool === BuildingType.None;
  const previewPos = hoveredTile ? gridToWorld(hoveredTile.x, hoveredTile.y) : [0, 0, 0];

  const initialZoom = useMemo(
    () => (typeof window !== 'undefined' && window.innerWidth < 640 ? 28 : 45),
    []
  );

  return (
    <div
      className={`absolute inset-0 transition-colors duration-1000 touch-none ${
        weather === WeatherType.Sunny
          ? 'bg-sky-900'
          : weather === WeatherType.Rainy
            ? 'bg-slate-800'
            : weather === WeatherType.Snowy
              ? 'bg-zinc-900'
              : 'bg-slate-950'
      }`}
    >
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/85 text-white p-6">
          <div className="max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 text-center space-y-3">
            <div className="text-base font-bold">
              {t('3B Şehir Görünümü Geri Yükleniyor', 'Restoring 3D City View')}
            </div>
            <p className="text-sm text-slate-300">
              {t(
                'Grafik bağlamı tarayıcı tarafından duraklatıldı. Harita otomatik olarak devam etmezse görünümü yenileyin.',
                'Graphics context was paused by the browser. Reload the view if the map does not resume automatically.'
              )}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold cursor-pointer"
            >
              {t('Görünümü Yenile', 'Reload View')}
            </button>
          </div>
        </div>
      )}
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          const canvasEl = gl.domElement;
          canvasEl.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvasEl.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <OrthographicCamera makeDefault zoom={initialZoom} position={[20, 20, 20]} near={-120} far={300} />

        <MapControls
          enableRotate={true}
          enableZoom={true}
          enableDamping={true}
          dampingFactor={0.12}
          screenSpacePanning={false}
          touches={{
            ONE: THREE.TOUCH.PAN,
            TWO: THREE.TOUCH.DOLLY_ROTATE,
          }}
          minZoom={12}
          maxZoom={110}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={0.1}
          target={[0, -0.5, 0]}
        />

        <ambientLight intensity={ambientIntensity} color={ambientColor} />
        <hemisphereLight args={['#e0f2fe', '#1e293b', 0.45]} />
        <directionalLight
          castShadow
          position={[15, 20, 10]}
          intensity={dirIntensity}
          color={dirColor}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-18}
          shadow-camera-right={18}
          shadow-camera-top={18}
          shadow-camera-bottom={-18}
        />
        <EnvErrorBoundary>
          <React.Suspense fallback={null}>
            <Environment preset="city" />
          </React.Suspense>
        </EnvErrorBoundary>

        <EnvironmentEffects weather={weather} />
        <StormyLightning active={weather === WeatherType.Stormy} />
        <WeatherParticles weather={weather} centerX={0} centerZ={0} />

        {/* Age-of-Empires City Perimeter Fortifications, Harbor Pier, Age Monuments & Commissioned Landmarks */}
        <CityAgeUpgrades
          cityLevel={cityLevel}
          researchedTechs={researchedTechs}
          landmarks={landmarks}
          hasExtraLand={extraLandTiles.length > 0}
        />

        <group>
          {grid.map((row, y) =>
            row.map((tile, x) => {
              const [wx, , wz] = gridToWorld(x, y);

              return (
                <React.Fragment key={`${x}-${y}`}>
                  <GroundTile
                    type={tile.buildingType}
                    x={x}
                    y={y}
                    grid={grid}
                    extraLandTiles={extraLandTiles}
                    onHover={handleHover}
                    onLeave={handleLeave}
                    onClick={onTileClick}
                  />

                  <group position={[wx, 0, wz]} raycast={() => null}>
                    {tile.buildingType !== BuildingType.None && tile.buildingType !== BuildingType.Road && (
                      <ProceduralBuilding
                        type={tile.buildingType}
                        baseColor={BUILDINGS[tile.buildingType].color}
                        x={x}
                        y={y}
                        cityLevel={cityLevel}
                      />
                    )}
                    {tile.buildingType === BuildingType.None && tile.blocked && (
                      <RockyObstacle x={x} y={y} />
                    )}
                  </group>
                </React.Fragment>
              );
            })
          )}

          {/* Purchased New Land Plots (10 acres per tile, up to 100 acres) */}
          {extraLandTiles.map((tile) => {
            const [wx, , wz] = gridToWorld(tile.x, tile.y);
            return (
              <React.Fragment key={`extra-${tile.x}-${tile.y}`}>
                <GroundTile
                  type={tile.buildingType}
                  x={tile.x}
                  y={tile.y}
                  grid={grid}
                  extraLandTiles={extraLandTiles}
                  isAnnexed
                  onHover={handleHover}
                  onLeave={handleLeave}
                  onClick={onTileClick}
                />
                {/* Stone coastal foundation beneath reclaimed acres */}
                <mesh position={[wx, -0.58, wz]} receiveShadow raycast={() => null}>
                  <boxGeometry args={[1.04, 0.2, 1.04]} />
                  <meshStandardMaterial color="#64748b" flatShading roughness={0.95} />
                </mesh>
                <group position={[wx, 0, wz]} raycast={() => null}>
                  {tile.buildingType !== BuildingType.None && tile.buildingType !== BuildingType.Road && (
                    <ProceduralBuilding
                      type={tile.buildingType}
                      baseColor={BUILDINGS[tile.buildingType].color}
                      x={tile.x}
                      y={tile.y}
                      cityLevel={cityLevel}
                    />
                  )}
                </group>
              </React.Fragment>
            );
          })}

          <group raycast={() => null}>
            <TrafficSystem grid={grid} extraLandTiles={extraLandTiles} />
            <PopulationSystem
              population={population}
              grid={grid}
              extraLandTiles={extraLandTiles}
            />

            {showPreview && hoveredTile && (
              <group position={[previewPos[0], 0, previewPos[2]]}>
                <Float speed={3} rotationIntensity={0} floatIntensity={0.1} floatingRange={[0, 0.1]}>
                  <ProceduralBuilding
                    type={hoveredTool}
                    baseColor={previewColor}
                    x={hoveredTile.x}
                    y={hoveredTile.y}
                    cityLevel={cityLevel}
                    transparent
                    opacity={0.7}
                  />
                </Float>
              </group>
            )}

            {remoteCursors.map((rc) =>
              rc.cursor ? (
                <RemoteCursor
                  key={rc.playerId}
                  x={rc.cursor.x}
                  y={rc.cursor.y}
                  color={rc.color}
                  name={rc.name}
                />
              ) : null
            )}

            {hoveredTile && (
              <Cursor
                x={hoveredTile.x}
                y={hoveredTile.y}
                color={isBulldoze ? '#ef4444' : showPreview ? '#ffffff' : '#000000'}
              />
            )}
          </group>
        </group>

        <SoftShadows size={10} samples={8} />
      </Canvas>
    </div>
  );
};

export default IsoMap;