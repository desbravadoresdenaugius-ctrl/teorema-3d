using System;
using System.IO;
using UnityEngine;

namespace Teorema3D.Core
{
    [Serializable]
    public class RosterHeroRecord
    {
        public string id;
        public int slot;
        public string status;
        public string name;
        public string race;
        public string dndClass;
        public string role;
        public string weightClass;
        public string weapon;
        public string defenseType;
        public HeroDimensions3D dimensions3D;
        public HeroMovementConfig3D movement3D;
        public HeroStats3D stats;
        public TripoAssetMeta tripo;
        public HeroAnimationSet3D animations;
    }

    [Serializable]
    public class RosterDocument
    {
        public string schemaVersion;
        public string project;
        public string animationParadigm;
        public int maxPlayers;
        public RosterHeroRecord[] heroes;
    }

    [Serializable]
    public class StageEnemySpawn
    {
        public string archetype;
        public float offsetX;
        public float z;
    }

    [Serializable]
    public class StageWaveData
    {
        public StageEnemySpawn[] enemies;
    }

    [Serializable]
    public class StageAreaData
    {
        public string id;
        public string name;
        public float startX;
        public float endX;
        public float lockTriggerX;
        public bool isBossArea;
        public StageWaveData[] waves;
    }

    [Serializable]
    public class Stage01Document
    {
        public string schemaVersion;
        public string stageNumber;
        public string stageId;
        public string name;
        public float laneHalfDepth;
        public StageAreaData[] areas;
    }

    /// <summary>
    /// Loads the SharedData JSON contracts shared identically with the Three.js Web 3D prototype.
    /// </summary>
    public static class SharedDataLoader3D
    {
        public static string SharedDataRoot =>
            Path.GetFullPath(Path.Combine(Application.dataPath, "..", "SharedData"));

        public static RosterDocument LoadRoster()
        {
            return LoadJson<RosterDocument>("teorema3d_roster.json");
        }

        public static Stage01Document LoadStage01()
        {
            return LoadJson<Stage01Document>("stage01_promenado.json");
        }

        public static RosterHeroRecord FindHero(RosterDocument doc, string heroId)
        {
            if (doc?.heroes == null) return null;
            foreach (var h in doc.heroes)
            {
                if (string.Equals(h.id, heroId, StringComparison.OrdinalIgnoreCase))
                    return h;
            }
            return null;
        }

        private static T LoadJson<T>(string fileName)
        {
            string fullPath = Path.Combine(SharedDataRoot, fileName);
            if (!File.Exists(fullPath))
            {
                throw new FileNotFoundException($"SharedData file not found: {fullPath}");
            }
            string raw = File.ReadAllText(fullPath);
            return JsonUtility.FromJson<T>(raw);
        }
    }
}
