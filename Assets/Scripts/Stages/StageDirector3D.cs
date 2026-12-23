using System;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.Stages
{
    /// <summary>
    /// Controls Stage 1 (1A -> 1B -> 1C -> 1D) arena locks, wave spawns, and boss gate progression.
    /// Reads layout directly from SharedData/stage01_promenado.json.
    /// </summary>
    public class StageDirector3D : MonoBehaviour
    {
        public Transform PlayerTransform;
        public int CurrentAreaIndex { get; private set; }
        public int CurrentWaveIndex { get; private set; }
        public bool IsArenaLocked { get; private set; }

        public Stage01Document StageData { get; private set; }

        public event Action<StageAreaData> OnAreaEntered;
        public event Action<StageAreaData, int> OnWaveTriggered;
        public event Action<StageAreaData> OnAreaCleared;
        public event Action OnStageCleared;

        private void Start()
        {
            try
            {
                StageData = SharedDataLoader3D.LoadStage01();
                if (StageData?.areas != null && StageData.areas.Length > 0)
                {
                    OnAreaEntered?.Invoke(StageData.areas[0]);
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[StageDirector3D] Could not load SharedData stage JSON: {ex.Message}");
            }
        }

        private void Update()
        {
            if (StageData?.areas == null || PlayerTransform == null) return;
            if (CurrentAreaIndex >= StageData.areas.Length || IsArenaLocked) return;

            var area = StageData.areas[CurrentAreaIndex];
            if (PlayerTransform.position.x >= area.lockTriggerX)
            {
                IsArenaLocked = true;
                CurrentWaveIndex = 0;
                OnWaveTriggered?.Invoke(area, CurrentWaveIndex);
            }
        }

        public void NotifyWaveCleared()
        {
            if (StageData?.areas == null || CurrentAreaIndex >= StageData.areas.Length) return;
            var area = StageData.areas[CurrentAreaIndex];

            CurrentWaveIndex++;
            if (area.waves != null && CurrentWaveIndex < area.waves.Length)
            {
                OnWaveTriggered?.Invoke(area, CurrentWaveIndex);
                return;
            }

            IsArenaLocked = false;
            OnAreaCleared?.Invoke(area);
            CurrentAreaIndex++;
            if (CurrentAreaIndex < StageData.areas.Length)
            {
                OnAreaEntered?.Invoke(StageData.areas[CurrentAreaIndex]);
            }
            else
            {
                OnStageCleared?.Invoke();
            }
        }
    }
}
