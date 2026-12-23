using System.Collections.Generic;
using UnityEngine;

namespace Teorema3D.CameraSystem
{
    /// <summary>
    /// Elevated 3/4 co-op camera (~38 deg pitch) tailored for 1-4 simultaneous local players.
    /// Dynamically adjusts zoom distance from party spread, respects arena bounds, and applies impact shake.
    /// </summary>
    public class CoopCameraRig3D : MonoBehaviour
    {
        public List<Transform> Targets = new List<Transform>();
        public Vector3 LookOffset = new Vector3(0f, 1.2f, 0f);
        public float PitchDeg = 38f;
        public float MinDistance = 12.5f;
        public float MaxDistance = 21.5f;
        public float SpreadZoomFactor = 0.85f;
        public float SmoothSpeed = 6.5f;

        public float MinFocusX = -12f;
        public float MaxFocusX = 102f;
        public float MaxFocusZ = 3.5f;

        private float _shakeIntensity;
        private float _shakeDuration;

        public void TriggerShake(float intensity, float duration)
        {
            _shakeIntensity = Mathf.Max(_shakeIntensity, intensity);
            _shakeDuration = Mathf.Max(_shakeDuration, duration);
        }

        private void LateUpdate()
        {
            if (Targets == null || Targets.Count == 0) return;

            Vector3 min = Vector3.positiveInfinity;
            Vector3 max = Vector3.negativeInfinity;
            int valid = 0;

            foreach (var t in Targets)
            {
                if (t == null || !t.gameObject.activeInHierarchy) continue;
                min = Vector3.Min(min, t.position);
                max = Vector3.Max(max, t.position);
                valid++;
            }
            if (valid == 0) return;

            Vector3 center = (min + max) * 0.5f;
            center.x = Mathf.Clamp(center.x, MinFocusX, MaxFocusX);
            center.z = Mathf.Clamp(center.z, -MaxFocusZ, MaxFocusZ);
            center.y = 0f;

            float spread = Vector3.Distance(new Vector3(min.x, 0f, min.z), new Vector3(max.x, 0f, max.z));
            float dist = Mathf.Clamp(MinDistance + spread * SpreadZoomFactor, MinDistance, MaxDistance);

            Quaternion pitchRot = Quaternion.Euler(PitchDeg, 0f, 0f);
            Vector3 desiredPos = center + LookOffset + pitchRot * new Vector3(0f, 0f, -dist);

            transform.position = Vector3.Lerp(transform.position, desiredPos, SmoothSpeed * Time.deltaTime);

            if (_shakeDuration > 0f)
            {
                _shakeDuration -= Time.deltaTime;
                transform.position += Random.insideUnitSphere * _shakeIntensity;
                _shakeIntensity = Mathf.Lerp(_shakeIntensity, 0f, 10f * Time.deltaTime);
            }

            transform.LookAt(center + LookOffset);
        }
    }
}
