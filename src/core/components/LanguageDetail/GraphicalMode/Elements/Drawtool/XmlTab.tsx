import React, { useEffect, useState } from 'react';
import { Row, Col } from 'react-bootstrap';
import XMLInput from './XMLInput';
import Canvas from './Canvas';
import ShapeRenderer from "./ShapeRenderer";

export default function XmlTab({ previewXml, setPreviewXml, xml, overlays, onXmlChange, viewMode }) {
  const [ scaleFactor, setScaleFactor ] = useState(1);

  // Este efecto se ejecutará cada vez que el estado "data" cambie
  useEffect(() => {
    setPreviewXml(xml);
  }, [xml]);

  useEffect(() => {
    setPreviewXml(xml);
  }, [previewXml]);

  const XMLInput_onXmlChange = (xml, icon, overlays) => {
    onXmlChange(xml, icon, overlays);
  };

  const handleRectangleShape = (e) => {
    let xml = `<shape aspect="variable" strokewidth="inherit">
    <background>
      <strokecolor color="#333333"/>
      <fillcolor color="#ffffff"/>
      <strokewidth width="3" fixed="1"/>
      <path>
              <move x="0" y="0"/>
              <line x="100" y="0"/>
              <line x="100" y="100"/>
              <line x="0" y="100"/>
              <line x="0" y="0"/>
              <close/> 
          </path>	 
    </background>
    <foreground>
      <fillstroke/>
    </foreground>
  </shape>`;
    onXmlChange(xml);
    return;
  };

  const handleCircleShape = (e) => {
    let xml = `<shape aspect="variable" strokewidth="inherit" >
        <background>
          <strokecolor color="#333333"/>
          <fillcolor color="#ffffff"/>
          <strokewidth width="3" fixed="1"/>
          <ellipse x="0" y="0" w="100" h="100" />	
          <fillstroke/>
        </background>
        <foreground>
          <fillstroke/>
        </foreground>
      </shape>`;
    onXmlChange(xml);
    return;
  };

  return (
    <Row className="mb-5">

    {/* Renderizar dinámicamente el Canvas o el XML */}
    {viewMode === 'canvas' ? (
      <div>
        <Canvas 
          xml={xml} 
          onXmlChange={XMLInput_onXmlChange} 
          elementOverlays={overlays}
          scaleFactor={scaleFactor} 
          onScaleFactorChange={setScaleFactor} 
        />
      </div>
    ) : (
      <Row>
        <Col md={6}>
          <XMLInput xml={xml} onXmlChange={XMLInput_onXmlChange} />
        </Col>
        <Col md={6}>
          <ShapeRenderer shapeXml={xml} />
        </Col>
      </Row>
    )}
  </Row>
  );
};