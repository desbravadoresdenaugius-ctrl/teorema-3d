Shader "Teorema3D/CelURP"
{
    Properties
    {
        _BaseMap ("Albedo / Tripo GLB Texture", 2D) = "white" {}
        _BaseColor ("Lit Tint", Color) = (1, 1, 1, 1)
        _MidColor ("Midtone Tint", Color) = (0.80, 0.78, 0.88, 1)
        _ShadowColor ("Shadow Tint (Hue-Shifted)", Color) = (0.36, 0.30, 0.52, 1)
        _RimColor ("Rim Highlight", Color) = (1.0, 0.92, 0.76, 1)
        _RimThreshold ("Rim Threshold", Range(0.2, 0.95)) = 0.68
        _HatchStrength ("Shadow Hatching", Range(0, 1)) = 0.25
        _OutlineColor ("Ink Outline Color", Color) = (0.08, 0.05, 0.11, 1)
        _OutlineWidth ("Outline Width (m)", Range(0.0, 0.05)) = 0.014
    }

    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }

        Pass
        {
            Name "ForwardCel"
            Tags { "LightMode"="UniversalForward" }
            Cull Back

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS   : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float2 uv         : TEXCOORD2;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                float4 _BaseColor;
                float4 _MidColor;
                float4 _ShadowColor;
                float4 _RimColor;
                float _RimThreshold;
                float _HatchStrength;
                float4 _OutlineColor;
                float _OutlineWidth;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs nrmInputs = GetVertexNormalInputs(IN.normalOS);
                OUT.positionCS = posInputs.positionCS;
                OUT.positionWS = posInputs.positionWS;
                OUT.normalWS = nrmInputs.normalWS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);
                Light mainLight = GetMainLight();
                float3 N = normalize(IN.normalWS);
                float3 L = normalize(mainLight.direction);
                float3 V = normalize(GetCameraPositionWS() - IN.positionWS);

                float ndotl = dot(N, L);
                float band1 = smoothstep(0.02, 0.06, ndotl);
                float band2 = smoothstep(0.50, 0.56, ndotl);

                half3 ramp = lerp(_ShadowColor.rgb, _MidColor.rgb, band1);
                ramp = lerp(ramp, _BaseColor.rgb, band2);
                half3 color = tex.rgb * ramp * mainLight.color;

                // Subtle diagonal comic hatching inside deep shadows
                float hatch = sin((IN.positionCS.x + IN.positionCS.y) * 0.65);
                color *= 1.0 - ((1.0 - band1) * _HatchStrength * step(0.4, hatch) * 0.25);

                // Crisp anime rim light
                float fresnel = 1.0 - saturate(dot(N, V));
                float rim = smoothstep(_RimThreshold, _RimThreshold + 0.05, fresnel * saturate(ndotl + 0.35));
                color += _RimColor.rgb * rim * 0.5;

                return half4(color, 1.0);
            }
            ENDHLSL
        }

        Pass
        {
            Name "InkOutline"
            Tags { "LightMode"="SRPDefaultUnlit" }
            Cull Front

            HLSLPROGRAM
            #pragma vertex vertOutline
            #pragma fragment fragOutline
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
            };

            CBUFFER_START(UnityPerMaterial)
                float4 _OutlineColor;
                float _OutlineWidth;
            CBUFFER_END

            Varyings vertOutline(Attributes IN)
            {
                Varyings OUT;
                float3 extruded = IN.positionOS.xyz + normalize(IN.normalOS) * _OutlineWidth;
                OUT.positionCS = TransformObjectToHClip(extruded);
                return OUT;
            }

            half4 fragOutline(Varyings IN) : SV_Target
            {
                return half4(_OutlineColor.rgb, 1.0);
            }
            ENDHLSL
        }
    }
}
